"use client"; // This is the magic line

import { SerwistProvider } from "@serwist/turbopack/react";

export default function PWAUpdater() {
  return <SerwistProvider swUrl="/serwist/sw.js" />;
}
