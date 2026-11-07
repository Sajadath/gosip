"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { RoomInfo } from "@/shared/chat";

export interface RecentRoom {
  id: string;
  title: string;
  href: string;
  visitedAt: string;
}

interface RecentRoomsState {
  rooms: RecentRoom[];
  remember: (room: RoomInfo) => void;
  forget: (id: string) => void;
}

/** Private rooms this device has visited, so they're one tap away from the home page. */
export const useRecentRooms = create<RecentRoomsState>()(
  persist(
    (set) => ({
      rooms: [],
      remember: (room) =>
        set((state) => ({
          rooms: [
            { id: room.id, title: room.title, href: room.href, visitedAt: new Date().toISOString() },
            ...state.rooms.filter((item) => item.id !== room.id),
          ].slice(0, 12),
        })),
      forget: (id) => set((state) => ({ rooms: state.rooms.filter((item) => item.id !== id) })),
    }),
    { name: "gosip-rooms", storage: createJSONStorage(() => localStorage) },
  ),
);
