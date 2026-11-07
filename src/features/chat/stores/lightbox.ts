"use client";

import { create } from "zustand";

export interface LightboxImage {
  src: string;
  fileName: string;
  caption?: string;
  sender?: string;
  createdAt?: string;
}

interface LightboxState {
  image: LightboxImage | null;
  open: (image: LightboxImage) => void;
  close: () => void;
}

export const useLightbox = create<LightboxState>((set) => ({
  image: null,
  open: (image) => set({ image }),
  close: () => set({ image: null }),
}));
