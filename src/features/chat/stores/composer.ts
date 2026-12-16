"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Message, Room } from "@/shared/chat";
import { releaseStaged, stageFiles, type StagedFile } from "../files";

interface ComposerState {
  drafts: Partial<Record<Room, string>>;
  replyTo: Partial<Record<Room, Message>>;
  editing: Partial<Record<Room, Message>>;
  staged: Partial<Record<Room, StagedFile[]>>;
  focusSignal: number;
  setDraft: (room: Room, value: string | ((previous: string) => string)) => void;
  setReplyTo: (room: Room, message: Message | undefined) => void;
  setEditing: (room: Room, message: Message | undefined) => void;
  addFiles: (room: Room, files: Iterable<File>) => void;
  unstage: (room: Room, id: string) => void;
  /** Empties the tray. Pass `release: false` when the files were handed to the upload queue. */
  clearStaged: (room: Room, options?: { release?: boolean }) => void;
  requestFocus: () => void;
}

export const useComposer = create<ComposerState>()(
  persist(
    (set, get) => ({
      drafts: {},
      replyTo: {},
      editing: {},
      staged: {},
      focusSignal: 0,

      setDraft: (room, value) =>
        set((state) => ({
          drafts: {
            ...state.drafts,
            [room]: typeof value === "function" ? value(state.drafts[room] ?? "") : value,
          },
        })),

      setReplyTo: (room, message) =>
        set((state) => ({
          replyTo: { ...state.replyTo, [room]: message },
          editing: message ? { ...state.editing, [room]: undefined } : state.editing,
          focusSignal: message ? state.focusSignal + 1 : state.focusSignal,
        })),

      setEditing: (room, message) =>
        set((state) => ({
          editing: { ...state.editing, [room]: message },
          replyTo: message ? { ...state.replyTo, [room]: undefined } : state.replyTo,
          drafts: message ? { ...state.drafts, [room]: message.text } : state.drafts,
          focusSignal: message ? state.focusSignal + 1 : state.focusSignal,
        })),

      addFiles: (room, files) => {
        const accepted = stageFiles(files);
        if (accepted.length === 0) return;
        set((state) => ({
          staged: { ...state.staged, [room]: [...(state.staged[room] ?? []), ...accepted] },
          editing: { ...state.editing, [room]: undefined },
          focusSignal: state.focusSignal + 1,
        }));
      },

      unstage: (room, id) => {
        const current = get().staged[room] ?? [];
        releaseStaged(current.filter((item) => item.id === id));
        set((state) => ({ staged: { ...state.staged, [room]: current.filter((item) => item.id !== id) } }));
      },

      clearStaged: (room, { release = true } = {}) => {
        if (release) releaseStaged(get().staged[room] ?? []);
        set((state) => ({ staged: { ...state.staged, [room]: [] } }));
      },

      requestFocus: () => set((state) => ({ focusSignal: state.focusSignal + 1 })),
    }),
    {
      name: "gosip-drafts",
      storage: createJSONStorage(() => localStorage),
      partialize: ({ drafts }) => ({ drafts }),
    },
  ),
);
