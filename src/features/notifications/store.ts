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

  setActiveRoomId: (roomId: Room | null) => void;
  pushBanner: (item: IncomingNotification) => void;
  dismissBanner: (id: string) => void;
  clearRoomBanners: (roomId: Room) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setBannersEnabled: (enabled: boolean) => void;
  setDesktopEnabled: (enabled: boolean) => void;
  hydratePrefs: () => void;
}

const timers = new Map<string, number>();

export const useNotifications = create<NotificationState>((set, get) => ({
  soundEnabled: true,
  bannersEnabled: true,
  desktopEnabled: true,
  activeRoomId: null,
  banners: [],

  hydratePrefs: () => set(readPrefs()),

  setActiveRoomId: (activeRoomId) => {
    set({ activeRoomId });
    if (activeRoomId) get().clearRoomBanners(activeRoomId);
  },

  pushBanner: (item) => {
    set((state) => {
      // Replace any older banner from the same room so notifications stay clean and uncluttered
      const filtered = state.banners.filter((b) => b.roomId !== item.roomId && b.id !== item.id);
      return { banners: [item, ...filtered].slice(0, 3) };
    });

    const existingTimer = timers.get(item.id);
    if (existingTimer) window.clearTimeout(existingTimer);
    const id = window.setTimeout(() => {
      timers.delete(item.id);
      get().dismissBanner(item.id);
    }, 5_000);
    timers.set(item.id, id);
  },

  dismissBanner: (id) => {
    const t = timers.get(id);
    if (t) {
      window.clearTimeout(t);
      timers.delete(id);
    }
    set((state) => ({ banners: state.banners.filter((b) => b.id !== id) }));
  },

  clearRoomBanners: (roomId) => {
    set((state) => ({
      banners: state.banners.filter((b) => {
        if (b.roomId !== roomId) return true;
        const t = timers.get(b.id);
        if (t) {
          window.clearTimeout(t);
          timers.delete(b.id);
        }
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
