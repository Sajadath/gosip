"use client";

import { ArrowDown, UploadCloud } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { NameDialog } from "@/features/identity/NameDialog";
import { useIdentity, useIdentityReady } from "@/features/identity/store";
import { useElementHeight } from "@/hooks/useElementHeight";
import { useRecentRooms } from "@/features/rooms/store";
import type { Room, RoomInfo } from "@/shared/chat";
import { useDeleteMessage } from "../hooks/useMessageActions";
import { useRealtime } from "../hooks/useRealtime";
import { useUploadProcessor } from "../hooks/useUploadProcessor";
import { useComposer } from "../stores/composer";
import { useRoomUi } from "../stores/room";
import { AudioEngine } from "./AudioEngine";
import { ChatHeader } from "./ChatHeader";
import { Composer } from "./Composer";
import { Lightbox } from "./Lightbox";
import { MessageList, type MessageListHandle } from "./MessageList";
import { EmojiSheet } from "./reactions/EmojiSheet";
import { RoomInfoSheet } from "./RoomInfoSheet";
import { ListSkeleton } from "./states";

function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -top-40 left-1/2 h-80 w-[48rem] -translate-x-1/2 rounded-full bg-accent/[0.07] blur-[120px]" />
      <div className="absolute -bottom-40 -right-20 h-72 w-[36rem] rounded-full bg-sky-500/[0.05] blur-[120px]" />
    </div>
  );
}

function ScrollToBottomButton({ bottom, onClick }: { bottom: number; onClick: () => void }) {
  const atBottom = useRoomUi((state) => state.atBottom);
  const unread = useRoomUi((state) => state.unread);
  return (
    <AnimatePresence>
      {!atBottom && (
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 12, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.9 }}
          transition={{ type: "spring", stiffness: 420, damping: 30 }}
          onClick={onClick}
          aria-label={unread ? `${unread} new messages, jump to latest` : "Jump to latest"}
          style={{ bottom: bottom + 12 }}
          className="glass absolute right-4 z-20 flex size-11 items-center justify-center rounded-full text-ink shadow-xl ring-1 ring-line-strong transition hover:bg-elevated sm:right-[max(1rem,calc(50%-26rem))]"
        >
          <ArrowDown className="size-5" />
          {unread > 0 && (
            <span className="absolute -top-1.5 left-1/2 min-w-5 -translate-x-1/2 rounded-full bg-accent px-1.5 py-0.5 text-center text-[10px] font-bold text-accent-ink">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </motion.button>
      )}
    </AnimatePresence>
  );
}

function DeleteConfirmation({ room }: { room: Room }) {
  const pending = useRoomUi((state) => state.pendingDelete);
  const askDelete = useRoomUi((state) => state.askDelete);
  const remove = useDeleteMessage(room);
  return (
    <ConfirmDialog
      open={!!pending}
      onOpenChange={(open) => !open && askDelete(null)}
      title="Delete this message?"
      description={
        pending?.attachment
          ? "The message and its file will be removed for everyone in the room."
          : "It will be removed for everyone in the room."
      }
      confirmLabel="Delete"
      destructive
      onConfirm={() => pending && remove.mutate(pending)}
    />
  );
}

function hasFiles(event: DragEvent) {
  return [...event.dataTransfer.types].includes("Files");
}

function useRoomEntry(info: RoomInfo) {
  const [invited] = useState(
    () => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("invite"),
  );

  useEffect(() => {
    if (info.kind === "private") useRecentRooms.getState().remember(info);
    if (!invited) return;
    useRoomUi.getState().setInfoOpen(true);
    const url = new URL(window.location.href);
    url.searchParams.delete("invite");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, [info, invited]);
}

function RoomView({ info }: { info: RoomInfo }) {
  const room = info.id;
  useRealtime(room);
  useUploadProcessor(room);
  useRoomEntry(info);

  const listRef = useRef<MessageListHandle>(null);
  const headerRef = useRef<HTMLElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const headerHeight = useElementHeight(headerRef);
  const composerHeight = useElementHeight(composerRef);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);

  const scrollToBottom = () => listRef.current?.scrollToBottom();

  return (
    <div
      className="relative flex h-dvh flex-col overflow-hidden"
      onDragEnter={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        dragDepth.current += 1;
        setDragging(true);
      }}
      onDragOver={(event) => {
        if (hasFiles(event)) event.preventDefault();
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragging(false);
      }}
      onDrop={(event) => {
        dragDepth.current = 0;
        setDragging(false);
        const composer = useComposer.getState();
        if (event.dataTransfer.files.length > 0) {
          event.preventDefault();
          composer.addFiles(room, event.dataTransfer.files);
          return;
        }
        const text = event.dataTransfer.getData("text/plain");
        if (text) {
          event.preventDefault();
          composer.setDraft(room, (previous) => (previous ? `${previous} ${text}` : text));
          composer.requestFocus();
        }
      }}
    >
      <Backdrop />
      <ChatHeader room={info} ref={headerRef} />
      <MessageList
        ref={listRef}
        room={room}
        title={info.title}
        topInset={headerHeight}
        bottomInset={composerHeight}
      />
      <ScrollToBottomButton bottom={composerHeight} onClick={scrollToBottom} />
      <Composer ref={composerRef} room={room} onSent={() => window.setTimeout(scrollToBottom, 60)} />

      <AnimatePresence>
        {dragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-canvas/70 p-6 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.94 }}
              animate={{ scale: 1 }}
              className="flex w-full max-w-md flex-col items-center rounded-[32px] border-2 border-dashed border-accent/50 bg-accent/[0.06] px-8 py-14 text-center"
            >
              <span className="mb-4 flex size-16 items-center justify-center rounded-3xl bg-accent text-accent-ink shadow-[0_12px_40px_-8px_var(--color-accent)]">
                <UploadCloud className="size-8" />
              </span>
              <p className="text-lg font-semibold">Drop to share</p>
              <p className="mt-1 text-sm text-muted">Any file up to 500 MB</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <DeleteConfirmation room={room} />
      <RoomInfoSheet room={info} />
      <EmojiSheet room={room} />
      <Lightbox />
      <AudioEngine />
    </div>
  );
}

export default function ChatRoom({ room }: { room: RoomInfo }) {
  const ready = useIdentityReady();
  const name = useIdentity((state) => state.name);

  if (!ready) {
    return (
      <div className="flex h-dvh flex-col pt-24">
        <ListSkeleton />
      </div>
    );
  }

  return (
    <>
      <RoomView key={room.id} info={room} />
      <NameDialog open={!name} dismissible={false} />
    </>
  );
}
