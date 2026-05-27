import { SavedDataItem } from "@/app/api/local/localHelper";
import { RefObject } from "react";
import { create } from "zustand";

export interface ReplyStore {
  isReplying: boolean;
  replyObject: ReplyObject;
  textAreaRef: RefObject<HTMLTextAreaElement | null> | undefined;
  setTextAreaRef: (ref: RefObject<HTMLTextAreaElement | null>) => void;
  setReplyTo: (isReplying: boolean, replyObject: ReplyObject) => void;
}

export type ReplyObject = SavedDataItem["replyTo"];

export const useReplyStore = create<ReplyStore>((set) => ({
  isReplying: false,
  replyObject: undefined,
  textAreaRef: undefined,
  setTextAreaRef: (ref: RefObject<HTMLTextAreaElement | null>) =>
    set({ textAreaRef: ref }),
  setReplyTo: (isReplying: boolean, replyObject: ReplyObject) =>
    set({ isReplying, replyObject }),
}));
