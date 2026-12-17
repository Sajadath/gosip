"use client";

import { create } from "zustand";
import type { LiveStreamInfo, Room } from "@/shared/chat";

export type StreamMode = "idle" | "hosting" | "watching";
export type StreamLayout = "theater" | "mini" | "fullscreen";
export type StreamConnectionState = "idle" | "connecting" | "connected" | "failed";
export type StreamQuality = "720p30" | "1080p60";
export type StreamSource = "screen" | "camera";
export type CameraFacingMode = "user" | "environment";

export interface StreamChatPopup {
  id: string;
  senderName: string;
  senderAvatar: string | null;
  text: string;
  createdAt: number;
}

interface StreamStoreState {
  room: Room | null;
  peerId: string | null;
  streams: LiveStreamInfo[];
  mode: StreamMode;
  activeStreamId: string | null;
  layout: StreamLayout;
  sideChatOpen: boolean;
  popupChatEnabled: boolean;
  popups: StreamChatPopup[];
  connectionState: StreamConnectionState;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  hasSystemAudio: boolean;
  hasMicAudio: boolean;
  systemAudioMuted: boolean;
  micMuted: boolean;
  viewerVolume: number;
  viewerMuted: boolean;
  quality: StreamQuality;
  source: StreamSource;
  facingMode: CameraFacingMode;
  goLiveOpen: boolean;

  setRoom: (room: Room | null) => void;
  setPeerId: (peerId: string | null) => void;
  setStreams: (streams: LiveStreamInfo[]) => void;
  setGoLiveOpen: (open: boolean) => void;
  setLayout: (layout: StreamLayout) => void;
  setSideChatOpen: (open: boolean) => void;
  setPopupChatEnabled: (enabled: boolean) => void;
  pushPopup: (popup: Omit<StreamChatPopup, "createdAt">) => void;
  prunePopups: () => void;
  clearPopups: () => void;
  setViewerVolume: (volume: number) => void;
  setViewerMuted: (muted: boolean) => void;
  patch: (partial: Partial<StreamStoreState>) => void;
  resetSession: () => void;
}

const sessionDefaults = {
  mode: "idle" as StreamMode,
  activeStreamId: null as string | null,
  layout: "theater" as StreamLayout,
  connectionState: "idle" as StreamConnectionState,
  localStream: null as MediaStream | null,
  remoteStream: null as MediaStream | null,
  hasSystemAudio: false,
  hasMicAudio: false,
  systemAudioMuted: false,
  micMuted: false,
  source: "screen" as StreamSource,
  facingMode: "user" as CameraFacingMode,
  popups: [] as StreamChatPopup[],
};

const POPUP_TTL_MS = 6_500;
const MAX_POPUPS = 5;

export const useStreamStore = create<StreamStoreState>((set) => ({
  room: null,
  peerId: null,
  streams: [],
  sideChatOpen: true,
  popupChatEnabled: true,
  viewerVolume: 1,
  viewerMuted: false,
  quality: "1080p60",
  goLiveOpen: false,
  ...sessionDefaults,

  setRoom: (room) => set({ room }),
  setPeerId: (peerId) => set({ peerId }),
  setStreams: (streams) => set({ streams }),
  setGoLiveOpen: (goLiveOpen) => set({ goLiveOpen }),
  setLayout: (layout) => set({ layout }),
  setSideChatOpen: (sideChatOpen) => set({ sideChatOpen }),
  setPopupChatEnabled: (popupChatEnabled) => set({ popupChatEnabled }),

  pushPopup: (popup) =>
    set((state) => {
      if (state.popups.some((p) => p.id === popup.id)) return state;
      const next = [...state.popups, { ...popup, createdAt: Date.now() }].slice(-MAX_POPUPS);
      return { popups: next };
    }),

  prunePopups: () =>
    set((state) => {
      if (state.popups.length === 0) return state;
      const cutoff = Date.now() - POPUP_TTL_MS;
      const alive = state.popups.filter((p) => p.createdAt > cutoff);
      return alive.length === state.popups.length ? state : { popups: alive };
    }),

  clearPopups: () => set({ popups: [] }),
  setViewerVolume: (viewerVolume) => set({ viewerVolume: Math.max(0, Math.min(1, viewerVolume)), viewerMuted: viewerVolume === 0 }),
  setViewerMuted: (viewerMuted) => set({ viewerMuted }),
  patch: (partial) => set(partial),
  resetSession: () => set(sessionDefaults),
}));
