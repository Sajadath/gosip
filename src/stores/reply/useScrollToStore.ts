import { create } from "zustand";

interface ScrollMessageIdStore {
  scrollMessageId?: string;
  setScrollMessageId: (id: string | undefined) => void;
}

export const useScrollToStore = create<ScrollMessageIdStore>((set) => ({
  scrollMessageId: undefined,
  setScrollMessageId: (id: string | undefined) => set({ scrollMessageId: id }),
}));
