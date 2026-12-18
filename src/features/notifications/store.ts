"use client";

import { create } from "zustand";
import type { Room, RoomKind } from "@/shared/chat";

export interface IncomingNotification {
  id: string;
  roomId: Room;
  roomHref: string;
  roomTitle: string;
  roomKind: RoomKind;
  senderName: string;
  avatarUrl: string | null;
  body: string;
  createdAt: string;
}

const STORAGE_KEY = "gosip:notifications:v1";
const MAX_BANNERS = 8;
const AUTO_DISMISS_MS = 5_500;

interface SavedPrefs {
  soundEnabled: boolean;
  bannersEnabled: boolean;
  desktopEnabled: boolean;
}

function readPrefs(): SavedPrefs {
  if (typeof window === "undefined") {
    return { soundEnabled: true, bannersEnabled: true, desktopEnabled: true };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { soundEnabled: true, bannersEnabled: true, desktopEnabled: true };
    const parsed = JSON.parse(raw) as Partial<SavedPrefs>;
    return {
      soundEnabled: parsed.soundEnabled ?? true,
      bannersEnabled: parsed.bannersEnabled ?? true,
      desktopEnabled: parsed.desktopEnabled ?? true,
    };
  } catch {
    return { soundEnabled: true, bannersEnabled: true, desktopEnabled: true };
  }
}

function writePrefs(prefs: SavedPrefs) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

interface NotificationState extends SavedPrefs {
  activeRoomId: Room | null;
  banners: IncomingNotification[];
  paused: boolean;

  setActiveRoomId: (roomId: Room | null) => void;
  setPaused: (paused: boolean) => void;
  pushBanner: (item: IncomingNotification) => void;
  dismissBanner: (id: string) => void;
  dismissAllBanners: () => void;
  clearRoomBanners: (roomId: Room) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setBannersEnabled: (enabled: boolean) => void;
  setDesktopEnabled: (enabled: boolean) => void;
  hydratePrefs: () => void;
}

const timers = new Map<string, number>();

function clearBannerTimer(id: string) {
  const t = timers.get(id);
  if (t !== undefined) {
    window.clearTimeout(t);
    timers.delete(id);
  }
}

function clearAllTimers() {
  for (const t of timers.values()) window.clearTimeout(t);
  timers.clear();
}

function scheduleDismiss(id: string, delayMs: number, dismiss: (id: string) => void) {
  clearBannerTimer(id);
  const handle = window.setTimeout(() => {
    timers.delete(id);
    dismiss(id);
  }, delayMs);
  timers.set(id, handle);
}

export const useNotifications = create<NotificationState>((set, get) => ({
  soundEnabled: true,
  bannersEnabled: true,
  desktopEnabled: true,
  activeRoomId: null,
  banners: [],
  paused: false,

  hydratePrefs: () => set(readPrefs()),

  setActiveRoomId: (activeRoomId) => {
    set({ activeRoomId });
    if (activeRoomId) get().clearRoomBanners(activeRoomId);
  },

  setPaused: (paused) => {
    if (get().paused === paused) return;
    set({ paused });
    if (paused) {
      clearAllTimers();
    } else {
      const current = get().banners;
      current.forEach((b, idx) => {
        scheduleDismiss(b.id, AUTO_DISMISS_MS + idx * 350, get().dismissBanner);
      });
    }
  },

  pushBanner: (item) => {
    set((state) => {
      const filtered = state.banners.filter((b) => b.id !== item.id);
      const next = [item, ...filtered];
      const kept = next.slice(0, MAX_BANNERS);
      for (const dropped of next.slice(MAX_BANNERS)) {
        clearBannerTimer(dropped.id);
      }
      return { banners: kept };
    });

    if (!get().paused) {
      scheduleDismiss(item.id, AUTO_DISMISS_MS, get().dismissBanner);
    }
  },

  dismissBanner: (id) => {
    clearBannerTimer(id);
    set((state) => ({ banners: state.banners.filter((b) => b.id !== id) }));
  },

  dismissAllBanners: () => {
    clearAllTimers();
    set({ banners: [], paused: false });
  },

  clearRoomBanners: (roomId) => {
    set((state) => ({
      banners: state.banners.filter((b) => {
        if (b.roomId !== roomId) return true;
        clearBannerTimer(b.id);
        return false;
      }),
    }));
  },

  setSoundEnabled: (soundEnabled) => {
    set({ soundEnabled });
    const s = get();
    writePrefs({ soundEnabled, bannersEnabled: s.bannersEnabled, desktopEnabled: s.desktopEnabled });
  },

  setBannersEnabled: (bannersEnabled) => {
    set({ bannersEnabled });
    const s = get();
    writePrefs({ soundEnabled: s.soundEnabled, bannersEnabled, desktopEnabled: s.desktopEnabled });
  },

  setDesktopEnabled: (desktopEnabled) => {
    set({ desktopEnabled });
    const s = get();
    writePrefs({ soundEnabled: s.soundEnabled, bannersEnabled: s.bannersEnabled, desktopEnabled });
  },
}));
