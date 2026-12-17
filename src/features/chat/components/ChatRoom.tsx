"use client";

import { ArrowDown, UploadCloud } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { useAuth } from "@/features/auth/store";
import { useElementHeight } from "@/hooks/useElementHeight";
import { SPRING_BOUNCY } from "@/lib/motion";
import type { Room, RoomInfo } from "@/shared/chat";
import { useDeleteMessage } from "../hooks/useMessageActions";
import { useRealtime } from "../hooks/useRealtime";
import { useUploadProcessor } from "../hooks/useUploadProcessor";
import { useComposer } from "../stores/composer";
import { useRoomUi } from "../stores/room";
import { AudioEngine } from "./AudioEngine";
import { ChatHeader } from "./ChatHeader";
import { Composer } from "./Composer";
import { DeleteLeaveDialog } from "./DeleteLeaveDialog";
import { ForwardDialog } from "./ForwardDialog";
import { Lightbox } from "./Lightbox";
import { MessageList, type MessageListHandle } from "./MessageList";
import { EmojiSheet } from "./reactions/EmojiSheet";
import { RoomInfoSheet } from "./RoomInfoSheet";
import { RoomSidebar } from "./RoomSidebar";
import { UserProfileDialog } from "./UserProfileDialog";
import { ListSkeleton } from "./states";
import { GoLiveDialog } from "@/features/stream/GoLiveDialog";
import { StreamStage } from "@/features/stream/StreamStage";

function ScrollToBottomButton({ bottom, onClick }: { bottom: number; onClick: () => void }) {
  const atBottom = useRoomUi((state) => state.atBottom);
  const unread = useRoomUi((state) => state.unread);
  return (
    <AnimatePresence>
      {!atBottom && (
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 14, scale: 0.85 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14, scale: 0.85 }}
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.92 }}
          transition={SPRING_BOUNCY}
          onClick={onClick}
          aria-label={unread ? `${unread} new messages, jump to latest` : "Jump to latest"}
          style={{ bottom: bottom + 10 }}
          className="tg-glass absolute right-4 z-20 flex size-11 items-center justify-center rounded-full text-ink sm:right-[max(1rem,calc(50%-23rem))]"
        >
          <ArrowDown className="size-5" aria-hidden="true" />
          {unread > 0 && (
            <span className="absolute -top-2 left-1/2 min-w-5 -translate-x-1/2 rounded-full bg-accent px-1.5 py-0.5 text-center text-[10px] font-semibold tabular-nums text-accent-ink shadow-sm">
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
          ? "The message and its uploaded file will be permanently deleted from disk for everyone in the chat."
          : "It will be permanently removed for everyone in the chat."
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

function RoomView({ initialInfo }: { initialInfo: RoomInfo }) {
  const liveInfo = useRoomUi((state) => (state.roomInfo?.id === initialInfo.id ? state.roomInfo : null));
  const info = liveInfo ?? initialInfo;
  const room = info.id;

  useEffect(() => {
    useRoomUi.getState().resetForRoom(initialInfo);
    return () => useRoomUi.getState().reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialInfo.id]);

  useRealtime(room);
  useUploadProcessor(room);

  const listRef = useRef<MessageListHandle>(null);
  const headerRef = useRef<HTMLElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const headerHeight = useElementHeight(headerRef);
  const composerHeight = useElementHeight(composerRef);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);

  const scrollToBottom = () => listRef.current?.scrollToBottom();
  const jumpTo = (id: string) => listRef.current?.jumpTo(id);

  return (
    <div className="tg-wallpaper flex h-dvh w-full overflow-hidden">
      <RoomSidebar currentRoom={info} />

      <div
        className="relative z-[1] flex min-w-0 flex-1 flex-col overflow-hidden"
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
        <ChatHeader room={info} onJump={jumpTo} ref={headerRef} />
        <MessageList
          ref={listRef}
          room={room}
          roomInfo={info}
          topInset={headerHeight}
          bottomInset={composerHeight}
        />
        <ScrollToBottomButton bottom={composerHeight} onClick={scrollToBottom} />
        <Composer ref={composerRef} room={room} onSent={() => window.setTimeout(scrollToBottom, 60)} />
        <AnimatePresence>
          <StreamStage roomInfo={info} />
        </AnimatePresence>

        <AnimatePresence>
          {dragging && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-scrim p-6 backdrop-blur-sm"
            >
              <motion.div
                initial={{ scale: 0.96 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="tg-glass flex w-full max-w-sm flex-col items-center rounded-[24px] px-8 py-12 text-center"
              >
                <span className="mb-4 flex size-14 items-center justify-center rounded-full bg-accent text-accent-ink">
                  <UploadCloud className="size-7" aria-hidden="true" />
                </span>
                <p className="text-base font-semibold text-ink">Drop files to send</p>
                <p className="mt-1 text-sm text-muted">Photos, videos, voice, or files up to 500&nbsp;MB</p>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {!info.isDraft && <RoomInfoSheet room={info} />}
      <UserProfileDialog room={info} />
      {!info.isDraft && <GoLiveDialog room={room} />}
      <DeleteConfirmation room={room} />
      <DeleteLeaveDialog activeRoomId={room} />
      <ForwardDialog room={room} />
      <EmojiSheet room={room} />
      <Lightbox />
      <AudioEngine />
    </div>
  );
}

export default function ChatRoom({ room }: { room: RoomInfo }) {
  const { isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="tg-wallpaper flex h-dvh flex-col pt-20">
        <div className="relative z-[1] h-full">
          <ListSkeleton />
        </div>
      </div>
    );
  }

  return <RoomView key={room.id} initialInfo={room} />;
}
