"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { LogoMark } from "@/components/ui/Logo";
import { motion } from "motion/react";
import type { Progress } from "@/server/maintenance";

export function RestoreGate({ children }: { children: ReactNode }) {
  const waiting = usePathname() === "/restoring";
  const [state, set] = useState<Progress>();
  useEffect(() => {
    let navigating = false;
    const events = new EventSource("/api/maintenance");
    const url = new URL(location.href);
    function update(p: Progress) {
      if (navigating) return;
      set(p);
      if (p.active && !waiting) {
        navigating = true;
        location.replace(
          "/restoring?from=" + encodeURIComponent(location.pathname + location.search + location.hash),
        );
      } else if (!p.active && waiting) {
        navigating = true;
        const from = url.searchParams.get("from") || "/";
        const dest = new URL(from, location.origin);
        if (p.failed) sessionStorage.setItem("restore-error", p.step);
        location.replace(dest.origin === location.origin && dest.pathname !== "/restoring" ? dest.href : "/");
      }
    }
    events.onmessage = (e) => update(JSON.parse(e.data));
    const poll = () => {
      if (events.readyState !== 1)
        void fetch("/api/maintenance", { cache: "no-store" })
          .then((r) => r.json())
          .then(update)
          .catch(() => {});
    };
    const timer = setInterval(poll, 2000);
    return () => {
      events.close();
      clearInterval(timer);
    };
  }, [waiting]);
  if (!waiting && !state?.active) return children;
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-6 text-ink">
      <div className="w-full max-w-sm text-center" role="status">
        <LogoMark className="mx-auto mb-5 size-12" />
        <h1 className="text-xl font-semibold">Restoring Gosip</h1>
        <p className="mt-2 text-sm text-muted">
          Activity is paused. You’ll return to your page when the restore is complete.
        </p>
        <div className="mt-7 flex justify-between gap-3 text-xs font-medium">
          <span>{state?.step ?? "Connecting"}</span>
          <span className="tabular-nums">{state?.percent ?? 0}%</span>
        </div>
        <div
          role="progressbar"
          aria-label="Restore progress"
          aria-valuenow={state?.percent ?? 0}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised"
        >
          <motion.div
            className="h-full origin-left rounded-full bg-accent"
            animate={{ scaleX: (state?.percent ?? 0) / 100 }}
            initial={{ scaleX: 0 }}
          />
        </div>
      </div>
    </main>
  );
}
