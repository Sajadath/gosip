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
  /** Snapshot of the user's lastReadAt when entering the room (anchors the "Unread messages" divider). */
  initialLastReadAt: string | null;
  /** True once MessageList has completed initial positioning (at unread divider or bottom). */
  listPositioned: boolean;
  /** Ordered IDs of unseen messages that @mention the current user in this room. */
  mentionIds: string[];
  highlightedId: string | null;
  pendingDelete: Message | null;
  pendingBatchDelete: Message[] | null;
  forwardMessages: Message[];
  /** Multi-select mode: selected message IDs. Non-empty = selection mode active. */
  selectedIds: string[];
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
  setUnread: (count: number) => void;
  setAtBottom: (atBottom: boolean) => void;
  setListPositioned: (ready: boolean) => void;
  addMention: (messageId: string) => void;
  markMentionSeen: (messageId: string) => void;
  highlight: (id: string | null) => void;
  askDelete: (message: Message | null) => void;
  askBatchDelete: (messages: Message[] | null) => void;
  openForward: (messages: Message | Message[] | null) => void;
  enterSelection: (messageId: string) => void;
  toggleSelected: (messageId: string) => void;
  removeFromSelection: (messageIds: string[]) => void;
  clearSelection: () => void;
  askRoomAction: (action: RoomActionPrompt | null) => void;
  setInfoOpen: (open: boolean) => void;
  setSidebarOpen: (open: boolean) => void;
  openProfile: (userId: string | null) => void;
  openPicker: (message: Message | null) => void;
  resetForRoom: (info: RoomInfo) => void;
  reset: () => void;
}

const TYPING_TTL = 4_000;
const membersByRoom = new Map<string, Member[]>();

const initial = {
  connection: "online" as ConnectionStatus,
  roomInfo: null as RoomInfo | null,
  members: [] as Member[],
  banned: [] as BannedMember[],
  typing: {},
  unread: 0,
  atBottom: true,
  initialLastReadAt: null as string | null,
  listPositioned: false,
  mentionIds: [] as string[],
  highlightedId: null as string | null,
  pendingDelete: null as Message | null,
  pendingBatchDelete: null as Message[] | null,
  forwardMessages: [] as Message[],
  selectedIds: [] as string[],
  roomAction: null as RoomActionPrompt | null,
  infoOpen: false,
  sidebarOpen: false,
  profileUserId: null as string | null,
  pickerFor: null as Message | null,
};

export const useRoomUi = create<RoomUiState>((set, get) => ({
  ...initial,

  setConnection: (connection) => set({ connection }),
  setRoomInfo: (roomInfo) => set({ roomInfo }),
  setMembers: (members) =>
    set((state) => {
      if (state.roomInfo?.id) membersByRoom.set(state.roomInfo.id, members);
      return { members };
    }),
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
  setUnread: (unread) => set({ unread }),
  setAtBottom: (atBottom) =>
    set((state) => ({
      atBottom,
      unread: atBottom && state.listPositioned ? 0 : state.unread,
    })),
  setListPositioned: (listPositioned) => set({ listPositioned }),

  addMention: (messageId) =>
    set((state) =>
      state.mentionIds.includes(messageId) ? state : { mentionIds: [...state.mentionIds, messageId] },
    ),
  markMentionSeen: (messageId) =>
    set((state) =>
      state.mentionIds.includes(messageId)
        ? { mentionIds: state.mentionIds.filter((id) => id !== messageId) }
        : state,
    ),

  highlight: (highlightedId) => set({ highlightedId }),
  askDelete: (pendingDelete) => set({ pendingDelete }),
  askBatchDelete: (pendingBatchDelete) => set({ pendingBatchDelete }),
  openForward: (input) =>
    set({
      forwardMessages: !input ? [] : Array.isArray(input) ? input : [input],
    }),
  enterSelection: (messageId) => set({ selectedIds: [messageId] }),
  toggleSelected: (messageId) =>
    set((state) => ({
      selectedIds: state.selectedIds.includes(messageId)
        ? state.selectedIds.filter((id) => id !== messageId)
        : [...state.selectedIds, messageId],
    })),
  removeFromSelection: (messageIds) =>
    set((state) => {
      if (state.selectedIds.length === 0) return state;
      const drop = new Set(messageIds);
      return { selectedIds: state.selectedIds.filter((id) => !drop.has(id)) };
    }),
  clearSelection: () => set({ selectedIds: [] }),

  askRoomAction: (roomAction) => set({ roomAction }),
  setInfoOpen: (infoOpen) => set({ infoOpen }),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  openProfile: (profileUserId) => set({ profileUserId }),
  openPicker: (pickerFor) => set({ pickerFor }),
  resetForRoom: (roomInfo) => {
    const hasUnread = (roomInfo.unreadCount ?? 0) > 0 && roomInfo.kind !== "saved" && !roomInfo.isDraft;
    const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
    set({
      ...initial,
      connection: isOffline ? "reconnecting" : "online",
      roomInfo,
      members: membersByRoom.get(roomInfo.id) ?? [],
      unread: hasUnread ? (roomInfo.unreadCount ?? 0) : 0,
      atBottom: !hasUnread,
      initialLastReadAt: hasUnread ? (roomInfo.myLastReadAt ?? "1970-01-01T00:00:00.000Z") : null,
      listPositioned: false,
      mentionIds: roomInfo.unreadMentionIds ?? [],
    });
  },
  reset: () => set(initial),
}));

export const selectOnlineCount = (state: RoomUiState) => state.members.filter((member) => member.online).length;
