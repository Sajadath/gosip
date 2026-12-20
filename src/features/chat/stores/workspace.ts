"use client";

import { create } from "zustand";
import type { RoomInfo } from "@/shared/chat";

interface WorkspaceState {
  /** Authoritative room registered by the currently mounted chat route page. */
  serverRoom: RoomInfo | null;
  /** Instant 0ms optimistic room selected on sidebar click before Next.js SSR settles. */
  optimisticRoom: RoomInfo | null;
  /** Active <ChatRoom> mount refcount so switching between chat routes never unmounts the shell. */
  mountCount: number;

  registerRoom: (room: RoomInfo) => void;
  unregisterRoom: () => void;
  selectOptimisticRoom: (room: RoomInfo) => void;
  clearOptimisticRoom: () => void;
}

export const useWorkspace = create<WorkspaceState>((set) => ({
  serverRoom: null,
  optimisticRoom: null,
  mountCount: 0,

  registerRoom: (room) =>
    set((state) => ({
      serverRoom: room,
      mountCount: state.mountCount + 1,
      optimisticRoom:
        state.optimisticRoom && state.optimisticRoom.id === room.id
          ? null
          : state.serverRoom && state.serverRoom.id !== room.id
            ? null
            : state.optimisticRoom,
    })),

  unregisterRoom: () =>
    set((state) => {
      const nextCount = Math.max(0, state.mountCount - 1);
      if (nextCount > 0) return { mountCount: nextCount };
      return { mountCount: 0, serverRoom: null, optimisticRoom: null };
    }),

  selectOptimisticRoom: (room) =>
    set((state) => {
      const current = state.optimisticRoom ?? state.serverRoom;
      if (current?.id === room.id) return state;
      return { optimisticRoom: room };
    }),

  clearOptimisticRoom: () => set({ optimisticRoom: null }),
}));

export function selectActiveRoom(state: WorkspaceState): RoomInfo | null {
  if (state.mountCount === 0 && !state.optimisticRoom) return null;
  return state.optimisticRoom ?? state.serverRoom;
}
