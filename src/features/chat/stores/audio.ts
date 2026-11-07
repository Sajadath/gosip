"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export interface Track {
  id: string;
  src: string;
  title: string;
  artist?: string;
  size?: number;
  /** Known length, used until (or instead of, for recorder output) the element reports one. */
  duration?: number;
}

const RATES = [1, 1.25, 1.5, 2, 0.75];

interface AudioState {
  element: HTMLAudioElement | null;
  track: Track | null;
  playing: boolean;
  buffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  rate: number;

  attach: (element: HTMLAudioElement | null) => void;
  toggle: (track?: Track) => void;
  pause: () => void;
  seek: (seconds: number) => void;
  skip: (seconds: number) => void;
  setVolume: (volume: number) => void;
  cycleRate: () => void;
  close: () => void;
  sync: (patch: Partial<Pick<AudioState, "playing" | "buffering" | "currentTime" | "duration">>) => void;
}

/** One app-wide audio element, so playback survives list virtualization and navigation. */
export const useAudio = create<AudioState>()(
  persist(
    (set, get) => ({
      element: null,
      track: null,
      playing: false,
      buffering: false,
      currentTime: 0,
      duration: 0,
      volume: 1,
      rate: 1,

      attach: (element) => {
        if (element) {
          element.volume = get().volume;
          element.playbackRate = get().rate;
        }
        set({ element });
      },

      toggle: (track) => {
        const { element, track: current } = get();
        if (!element) return;

        if (track && track.id !== current?.id) {
          element.src = track.src;
          element.playbackRate = get().rate;
          set({ track, currentTime: 0, duration: track.duration ?? 0, buffering: true });
          void element.play().catch(() => set({ playing: false, buffering: false }));
          return;
        }
        if (!current) return;
        if (element.paused) void element.play().catch(() => set({ playing: false }));
        else element.pause();
      },

      pause: () => get().element?.pause(),

      seek: (seconds) => {
        const { element, duration } = get();
        if (!element || !Number.isFinite(seconds)) return;
        const clamped = Math.min(Math.max(seconds, 0), duration || element.duration || 0);
        element.currentTime = clamped;
        set({ currentTime: clamped });
      },

      skip: (seconds) => get().seek(get().currentTime + seconds),

      setVolume: (volume) => {
        const element = get().element;
        if (element) element.volume = volume;
        set({ volume });
      },

      cycleRate: () => {
        const next = RATES[(RATES.indexOf(get().rate) + 1) % RATES.length];
        const element = get().element;
        if (element) element.playbackRate = next;
        set({ rate: next });
      },

      close: () => {
        const element = get().element;
        if (element) {
          element.pause();
          element.removeAttribute("src");
          element.load();
        }
        set({ track: null, playing: false, currentTime: 0, duration: 0, buffering: false });
      },

      sync: (patch) => set(patch),
    }),
    {
      name: "gosip-audio",
      storage: createJSONStorage(() => localStorage),
      partialize: ({ volume, rate }) => ({ volume, rate }),
    },
  ),
);
