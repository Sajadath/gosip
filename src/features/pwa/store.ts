"use client";

import { create } from "zustand";

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
}

interface InstallState {
  deferred: BeforeInstallPromptEvent | null;
  setDeferred: (event: BeforeInstallPromptEvent | null) => void;
  install: () => Promise<void>;
}

export const useInstallPrompt = create<InstallState>((set, get) => ({
  deferred: null,
  setDeferred: (deferred) => set({ deferred }),
  install: async () => {
    const event = get().deferred;
    if (!event) return;
    await event.prompt();
    const { outcome } = await event.userChoice;
    if (outcome === "accepted") set({ deferred: null });
  },
}));
