"use client";

import { create } from "zustand";
import type { Activity, Member, Message } from "@/shared/chat";

export type ConnectionStatus = "connecting" | "online" | "reconnecting";

interface RoomUiState {
  connection: ConnectionStatus;
  members: Member[];
  typing: Record<string, { name: string; activity: Activity; until: number }>;
  unread: number;
  atBottom: boolean;
  highlightedId: string | null;
  pendingDelete: Message | null;
  infoOpen: boolean;
  /** Message whose full emoji picker is open (touch devices). */
  pickerFor: Message | null;

  setConnection: (status: ConnectionStatus) => void;
  setMembers: (members: Member[]) => void;
  markTyping: (clientId: string, name: string, activity: Activity) => void;
  clearTyping: (clientId?: string) => void;
  pruneTyping: () => void;
  bumpUnread: () => void;
  setAtBottom: (atBottom: boolean) => void;
  highlight: (id: string | null) => void;
  askDelete: (message: Message | null) => void;
  setInfoOpen: (open: boolean) => void;
  openPicker: (message: Message | null) => void;
  reset: () => void;
}

const TYPING_TTL = 4_000;

const initial = {
  connection: "connecting" as ConnectionStatus,
  members: [] as Member[],
  typing: {},
  unread: 0,
  atBottom: true,
  highlightedId: null,
  pendingDelete: null,
  infoOpen: false,
  pickerFor: null,
};

export const useRoomUi = create<RoomUiState>((set, get) => ({
  ...initial,

  setConnection: (connection) => set({ connection }),
  setMembers: (members) => set({ members }),

  markTyping: (clientId, name, activity) =>
    set((state) => ({ typing: { ...state.typing, [clientId]: { name, activity, until: Date.now() + TYPING_TTL } } })),

  clearTyping: (clientId) =>
    set((state) => {
      if (!clientId) return { typing: {} };
      if (!(clientId in state.typing)) return state;
      const typing = { ...state.typing };
      delete typing[clientId];
      return { typing };
    }),

  pruneTyping: () => {
    const now = Date.now();
    const entries = Object.entries(get().typing);
    const alive = entries.filter(([, entry]) => entry.until > now);
    if (alive.length !== entries.length) set({ typing: Object.fromEntries(alive) });
  },

  bumpUnread: () => set((state) => ({ unread: state.unread + 1 })),
  setAtBottom: (atBottom) => set((state) => ({ atBottom, unread: atBottom ? 0 : state.unread })),
  highlight: (highlightedId) => set({ highlightedId }),
  askDelete: (pendingDelete) => set({ pendingDelete }),
  setInfoOpen: (infoOpen) => set({ infoOpen }),
  openPicker: (pickerFor) => set({ pickerFor }),
  reset: () => set(initial),
}));

export const selectOnlineCount = (state: RoomUiState) => state.members.filter((member) => member.online).length;
