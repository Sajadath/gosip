/// <reference lib="webworker" />
import { defaultCache } from "@serwist/turbopack/worker";
import { CacheFirst, ExpirationPlugin, NetworkOnly, Serwist } from "serwist";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";

declare const self: ServiceWorkerGlobalScope &
  SerwistGlobalConfig & {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  };

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    // Immutable Apple emoji artwork can be served instantaneously from cache
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/api/emoji/"),
      handler: new CacheFirst({
        cacheName: "gosip-apple-emojis-v1",
        plugins: [new ExpirationPlugin({ maxEntries: 1500, maxAgeSeconds: 60 * 60 * 24 * 90 })],
      }),
    },
    // Live data (SSE, uploads, range-requested media) must never go through a cache.
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/api/"),
      handler: new NetworkOnly(),
    },
    ...defaultCache,
  ],
});

serwist.addEventListeners();
self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      const { href, roomId } = event.data?.json() ?? {};
      if (!href || new URL(href, self.location.origin).origin !== self.location.origin) return;
      const windows = await self.clients.matchAll({ type: "window" });
      if (windows.some((w) => w.visibilityState === "visible")) return;
      await self.registration.showNotification("Gosip", {
        body: "New message",
        tag: "room-" + roomId,
        data: { href },
      });
    })(),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data.href));
});
