import ReactQueryProvider from "@/providers/ReactQueryProvider";
import ToastifyProvider from "@/providers/ToastifyProvider";
import { Viewport } from "next";
import "./globals.css";
import PWAUpdater from "@/providers/PWAUpdater";

export const metadata = {
  title: "Gosip",
  description: "Share wtf you want",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Gosip",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body
        className={` relative antialiased bg-chat-bg text-chat-text h-dvh overflow-y-scroll`}
      >
        <ReactQueryProvider>
          <ToastifyProvider>{children}</ToastifyProvider>
        </ReactQueryProvider>
        <PWAUpdater />
      </body>
    </html>
  );
}
