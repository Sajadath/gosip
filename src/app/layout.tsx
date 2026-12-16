import "@fontsource-variable/vazirmatn";
import "sileo/styles.css";
import "./globals.css";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { DARK_THEME_COLOR, LIGHT_THEME_COLOR, THEME_INIT_SCRIPT } from "@/lib/theme-constants";
import Providers from "@/providers/Providers";

export const metadata: Metadata = {
  title: { default: "Gosip", template: "%s · Gosip" },
  description: "Share anything, instantly. A realtime room for messages, files, voice and video.",
  applicationName: "Gosip",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Gosip" },
  formatDetection: { telephone: false },
  icons: { icon: "/favicon.ico", apple: "/icon-192x192.png" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: LIGHT_THEME_COLOR },
    { media: "(prefers-color-scheme: dark)", color: DARK_THEME_COLOR },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" dir="ltr" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-dvh overflow-x-hidden">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
