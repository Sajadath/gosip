import type { NextConfig } from "next";
import { withSerwist } from "@serwist/turbopack";

const nextConfig: NextConfig = {
  reactCompiler: true,
  images: {
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
        pathname: "/api/local/**",
      },
      {
        hostname: "localhost",
        pathname: "/api/images/**",
      },
      {
        protocol: "https",
        hostname: "gosip.ir",
        pathname: "/api/local/**",
      },
    ],
    localPatterns: [
      {
        // Allow local API route that serves imag es using a query string, e.g. /api/local/download-file?name=...jpg
        pathname: "/api/local/download-file/**",

        // search is omitted so query strings like ?name=... are allowed
      },
      {
        // Allow local API route that serves imag es using a query string, e.g. /api/local/download-file?name=...jpg
        pathname: "/api/local/**",

        // search is omitted so query strings like ?name=... are allowed
      },
    ],
  },
};

export default withSerwist(nextConfig);
