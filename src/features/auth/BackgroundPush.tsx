import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { sileo } from "sileo";
export function BackgroundPush() {
  const supported = typeof window !== "undefined" && "PushManager" in window && "serviceWorker" in navigator;
  const [busy, set] = useState(false);
  const { data, refetch } = useQuery({
    queryKey: ["device-push"],
    enabled: supported,
    queryFn: async () => {
      const r = await fetch("/api/push");
      if (!r.ok) throw Error();
      return r.json() as Promise<{ enabled: boolean; publicKey: string }>;
    },
  });
  async function toggle() {
    if (!data) return;
    set(true);
    try {
      if (!data.enabled && (await Notification.requestPermission()) !== "granted")
        throw Error("Notifications not permitted");
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg?.active) throw Error("Install or reload Gosip first");
      const pm = reg.pushManager;
      const subscription = data.enabled
        ? await pm.getSubscription()
        : await pm.subscribe({ userVisibleOnly: true, applicationServerKey: data.publicKey });
      const res = await fetch("/api/push", {
        method: data.enabled ? "DELETE" : "POST",
        body: JSON.stringify(subscription),
      });
      if (!res.ok) throw Error("Could not update push settings");
      if (data.enabled) await subscription?.unsubscribe();
      if (data.enabled) localStorage.removeItem("gosip-push-enabled");
      else localStorage.setItem("gosip-push-enabled", "1");
      await refetch();
    } catch (e) {
      sileo.error({ title: (e as Error).message });
    } finally {
      set(false);
    }
  }
  return (
    <label className="mb-3 flex items-center gap-4 border-b border-line pb-3 text-sm font-semibold">
      Background push{" "}
      {supported ? (
        <input type="checkbox" disabled={!data || busy} checked={!!data?.enabled} onChange={() => void toggle()} />
      ) : (
        <span className="text-xs">Unavailable</span>
      )}
    </label>
  );
}
