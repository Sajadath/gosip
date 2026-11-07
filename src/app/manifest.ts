import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Gosip",
    short_name: "Gosip",
    description: "Share anything, instantly. A realtime room for messages, files, voice and video.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    orientation: "portrait",
    background_color: "#07080a",
    theme_color: "#07080a",
    categories: ["social", "productivity", "utilities"],
    icons: [
      { src: "/icon-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
    shortcuts: [{ name: "Open the lounge", short_name: "Lounge", url: "/chat" }],
  };
}
