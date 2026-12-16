"use client";

import { Mic, MonitorUp, Volume2 } from "lucide-react";
import { motion } from "motion/react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";
import { SPRING_PILL } from "@/lib/motion";
import type { Room } from "@/shared/chat";
import { streamEngine } from "./engine";
import { useStreamStore, type StreamQuality } from "./store";

export function GoLiveDialog({ room }: { room: Room }) {
  const open = useStreamStore((state) => state.goLiveOpen);
  const setOpen = useStreamStore((state) => state.setGoLiveOpen);
  const defaultQuality = useStreamStore((state) => state.quality);

  const [title, setTitle] = useState("");
  const [quality, setQuality] = useState<StreamQuality>(defaultQuality);
  const [includeSystemAudio, setIncludeSystemAudio] = useState(true);
  const [includeMic, setIncludeMic] = useState(false);
  const [starting, setStarting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (starting) return;
    setStarting(true);
    try {
      const ok = await streamEngine.startHosting({
        room,
        title: title.trim(),
        includeSystemAudio,
        includeMic,
        quality,
      });
      if (ok) {
        setOpen(false);
        setTitle("");
      }
    } finally {
      setStarting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={
        <span className="flex items-center gap-2">
          <MonitorUp className="size-4 text-accent-text" aria-hidden="true" /> Go live
        </span>
      }
      description="Share your screen and audio right inside this chat so anyone here can watch live."
      className="max-w-[420px]"
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="stream-title" className="mb-1.5 block text-xs font-medium text-muted">
            Stream title <span className="text-subtle">(optional)</span>
          </label>
          <input
            id="stream-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Watching together, gaming, coding…"
            dir="auto"
            maxLength={80}
            className="h-10 w-full rounded-full bg-input-pill px-4 text-sm text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:ring-2 focus:ring-accent"
          />
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-muted">Stream quality</span>
          <div className="grid grid-cols-2 gap-1 rounded-full bg-input-pill p-1" role="radiogroup" aria-label="Stream quality">
            {(
              [
                { id: "1080p60", label: "1080p · 60 FPS" },
                { id: "720p30", label: "720p · 30 FPS" },
              ] as const
            ).map((opt) => {
              const selected = quality === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setQuality(opt.id)}
                  className={cn(
                    "relative h-8 rounded-full text-xs font-medium transition-colors",
                    selected ? "text-accent-text" : "text-muted hover:text-ink",
                  )}
                >
                  {selected && (
                    <motion.span
                      layoutId="stream-quality-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-full bg-accent-subtle"
                    />
                  )}
                  <span className="relative z-[1]">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 rounded-[18px] bg-input-pill p-3">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-full bg-accent-subtle text-accent-text">
                <Volume2 className="size-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-xs font-semibold text-ink">Share device / tab audio</span>
                <span className="block text-[11px] text-subtle">Enable &ldquo;Share audio&rdquo; in the screen picker</span>
              </span>
            </span>
            <input
              type="checkbox"
              checked={includeSystemAudio}
              onChange={(e) => setIncludeSystemAudio(e.target.checked)}
              className="size-4 accent-[var(--accent)]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-line pt-2.5">
            <span className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-full bg-raised text-muted">
                <Mic className="size-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-xs font-semibold text-ink">Include microphone</span>
                <span className="block text-[11px] text-subtle">Mix your voice cleanly with screen audio</span>
              </span>
            </span>
            <input
              type="checkbox"
              checked={includeMic}
              onChange={(e) => setIncludeMic(e.target.checked)}
              className="size-4 accent-[var(--accent)]"
            />
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={starting}>
            {starting ? (
              <Spinner className="size-4" />
            ) : (
              <>
                <MonitorUp className="size-4" aria-hidden="true" /> Choose screen &amp; go live
              </>
            )}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
