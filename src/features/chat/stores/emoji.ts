"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export const DEFAULT_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🔥"];

interface EmojiPrefs {
  recent: string[];
  use: (emoji: string) => void;
}

export const useEmojiPrefs = create<EmojiPrefs>()(
  persist(
    (set) => ({
      recent: [],
      use: (emoji) => set((state) => ({ recent: [emoji, ...state.recent.filter((item) => item !== emoji)].slice(0, 24) })),
    }),
    { name: "gosip-emoji", storage: createJSONStorage(() => localStorage) },
  ),
);

/** Six one-tap reactions: the defaults, with anything you use often bubbling in from the right. */
export function quickReactions(recent: string[]) {
  const extra = recent.filter((emoji) => !DEFAULT_REACTIONS.includes(emoji)).slice(0, 2);
  return [...DEFAULT_REACTIONS.slice(0, 6 - extra.length), ...extra];
}
