"use client";

import { create } from "zustand";
import type { Message, Room } from "@/shared/chat";
import type { StagedFile } from "../files";

export type UploadStatus = "queued" | "uploading" | "failed";

export interface UploadItem {
  /** Also used as the message id, so the realtime echo can be matched to this upload. */
  id: string;
  room: Room;
  file: File;
  caption?: string;
  replyTo?: Message;
  previewUrl?: string;
  status: UploadStatus;
  progress: number;
  loadedBytes: number;
  totalBytes: number;
  speedBps: number;
  error?: string;
  voice?: { duration: number; waveform: number[] };
}

interface UploadState {
  items: UploadItem[];
  enqueue: (room: Room, files: StagedFile[], options?: { caption?: string; replyTo?: Message }) => void;
  enqueueVoice: (room: Room, voice: { id: string; file: File; duration: number; waveform: number[]; replyTo?: Message }) => void;
  update: (id: string, patch: Partial<UploadItem>) => void;
  remove: (id: string) => void;
  cancel: (id: string) => void;
  retry: (id: string) => void;
}

const aborters = new Map<string, () => void>();

export function registerAborter(id: string, abort: () => void) {
  aborters.set(id, abort);
}

export function clearAborter(id: string) {
  aborters.delete(id);
}

export const useUploads = create<UploadState>((set, get) => ({
  items: [],

  enqueue: (room, files, options = {}) =>
    set((state) => ({
      items: [
        ...state.items,
        ...files.map((staged, index) => ({
          id: staged.id,
          room,
          file: staged.file,
          previewUrl: staged.previewUrl,
          caption: index === 0 ? options.caption : undefined,
          replyTo: index === 0 ? options.replyTo : undefined,
          status: "queued" as const,
          progress: 0,
          loadedBytes: 0,
          totalBytes: staged.file.size,
          speedBps: 0,
        })),
      ],
    })),

  enqueueVoice: (room, { id, file, duration, waveform, replyTo }) =>
    set((state) => ({
      items: [
        ...state.items,
        {
          id,
          room,
          file,
          replyTo,
          voice: { duration, waveform },
          status: "queued" as const,
          progress: 0,
          loadedBytes: 0,
          totalBytes: file.size,
          speedBps: 0,
        },
      ],
    })),

  update: (id, patch) =>
    set((state) => ({ items: state.items.map((item) => (item.id === id ? { ...item, ...patch } : item)) })),

  remove: (id) => {
    const item = get().items.find((entry) => entry.id === id);
    if (!item) return;
    if (item.previewUrl) setTimeout(() => URL.revokeObjectURL(item.previewUrl!), 10_000);
    aborters.delete(id);
    set((state) => ({ items: state.items.filter((entry) => entry.id !== id) }));
  },

  cancel: (id) => {
    aborters.get(id)?.();
    get().remove(id);
  },

  retry: (id) =>
    get().update(id, {
      status: "queued",
      progress: 0,
      loadedBytes: 0,
      speedBps: 0,
      error: undefined,
    }),
}));
