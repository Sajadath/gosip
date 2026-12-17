"use client";

import { create } from "zustand";
import type { Activity, BannedMember, Member, Message, RoomInfo } from "@/shared/chat";

export type ConnectionStatus = "connecting" | "online" | "reconnecting";

export interface RoomActionPrompt {
  room: RoomInfo;
  mode: "delete" | "leave";
}

interface RoomUiState {
  connection: ConnectionStatus;
  roomInfo: RoomInfo | null;
  members: Member[];
  banned: BannedMember[];
  typing: Record<string, { name: string; activity: Activity; until: number }>;
  unread: number;
  atBottom: boolean;
  highlightedId: string | null;
  pendingDelete: Message | null;
  forwardMessage: Message | null;
  roomAction: RoomActionPrompt | null;
  infoOpen: boolean;
  sidebarOpen: boolean;
  profileUserId: string | null;
  /** Message whose full emoji picker is open (touch devices). */
  pickerFor: Message | null;

  setConnection: (status: ConnectionStatus) => void;
  setRoomInfo: (info: RoomInfo | null) => void;
  setMembers: (members: Member[]) => void;
  markMemberRead: (userId: string, lastReadAt: string) => void;
  setBanned: (banned: BannedMember[]) => void;
  markTyping: (clientId: string, name: string, activity: Activity) => void;
  clearTyping: (clientId?: string) => void;
  pruneTyping: () => void;
  bumpUnread: () => void;
  setAtBottom: (atBottom: boolean) => void;
  highlight: (id: string | null) => void;
  askDelete: (message: Message | null) => void;
  openForward: (message: Message | null) => void;
  askRoomAction: (action: RoomActionPrompt | null) => void;
  setInfoOpen: (open: boolean) => void;
  setSidebarOpen: (open: boolean) => void;
  openProfile: (userId: string | null) => void;
  openPicker: (message: Message | null) => void;
  resetForRoom: (info: RoomInfo) => void;
  reset: () => void;
}

const TYPING_TTL = 4_000;

const initial = {
  connection: "connecting" as ConnectionStatus,
  roomInfo: null as RoomInfo | null,
  members: [] as Member[],
  banned: [] as BannedMember[],
  typing: {},
  unread: 0,
  atBottom: true,
  highlightedId: null,
  pendingDelete: null,
  forwardMessage: null as Message | null,
  roomAction: null as RoomActionPrompt | null,
  infoOpen: false,
  sidebarOpen: false,
  profileUserId: null as string | null,
  pickerFor: null,
};

export const useRoomUi = create<RoomUiState>((set, get) => ({
  ...initial,

  setConnection: (connection) => set({ connection }),
  setRoomInfo: (roomInfo) => set({ roomInfo }),
  setMembers: (members) => set({ members }),
  markMemberRead: (userId, lastReadAt) =>
    set((state) => {
      let changed = false;
      const members = state.members.map((m) => {
        if (m.id !== userId) return m;
        if (m.lastReadAt === lastReadAt) return m;
        changed = true;
        return { ...m, lastReadAt };
      });
      return changed ? { members } : state;
    }),
  setBanned: (banned) => set({ banned }),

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
  openForward: (forwardMessage) => set({ forwardMessage }),
  askRoomAction: (roomAction) => set({ roomAction }),
  setInfoOpen: (infoOpen) => set({ infoOpen }),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  openProfile: (profileUserId) => set({ profileUserId }),
  openPicker: (pickerFor) => set({ pickerFor }),
  resetForRoom: (roomInfo) => set({ ...initial, roomInfo }),
  reset: () => set(initial),
}));

export const selectOnlineCount = (state: RoomUiState) => state.members.filter((member) => member.online).length;
