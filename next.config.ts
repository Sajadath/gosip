import type { NextConfig } from "next";
import { withSerwist } from "@serwist/turbopack";

const nextConfig: NextConfig = {
  reactCompiler: true,
  poweredByHeader: false,
  serverExternalPackages: ["tar","web-push","music-metadata", "busboy", "@prisma/client", "prisma", "sharp"],
  images: {
    localPatterns: [{ pathname: "/api/chat/**" }, { pathname: "/api/avatars/**" }, { pathname: "/api/backgrounds/**" }],
    formats: ["image/webp"],
  },
  async rewrites() {
    // Links stored by older versions of the app keep working.
    return [
      {
        source: "/api/local/download-file/:filename",
        has: [{ type: "query", key: "pv", value: "true" }],
        destination: "/api/chat/private/files/:filename",
      },
      { source: "/api/local/download-file/:filename", destination: "/api/chat/public/files/:filename" },
      { source: "/api/local/download-file-pv/:filename", destination: "/api/chat/private/files/:filename" },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
        ],
      },
    ];
  },
};

export default withSerwist(nextConfig);
