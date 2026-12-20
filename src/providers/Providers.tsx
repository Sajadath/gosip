"use client";

import { SerwistProvider } from "@serwist/turbopack/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { Tooltip } from "radix-ui";
import { useState, type ReactNode } from "react";
import { Toaster } from "sileo";
import { GlobalRealtimeBridge } from "@/features/notifications/GlobalRealtimeBridge";
import { NotificationViewport } from "@/features/notifications/NotificationViewport";
import InstallPromptListener from "@/features/pwa/InstallPromptListener";
import { useTheme } from "@/lib/theme";
import {RestoreGate} from "./RestoreGate"

function ThemedToaster() {
  const { resolved } = useTheme();
  return (
    <Toaster
      position="top-center"
      theme={resolved === "dark" ? "light" : "dark"}
      offset={{ top: "max(env(safe-area-inset-top), 12px)" }}
    />
  );
}

export default function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1, staleTime: 30_000, gcTime: 20 * 60_000, refetchOnWindowFocus: false },
          mutations: { retry: 0 },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <Tooltip.Provider delayDuration={350} skipDelayDuration={150}>
          <RestoreGate>
          {children}
          <GlobalRealtimeBridge />
          <NotificationViewport />
          </RestoreGate>
        </Tooltip.Provider>
      </MotionConfig>
      <ThemedToaster />
      <InstallPromptListener />
      <SerwistProvider swUrl="/serwist/sw.js" />
    </QueryClientProvider>
  );
}
