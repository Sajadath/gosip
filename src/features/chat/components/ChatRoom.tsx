"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, AtSign, Copy, Forward, Trash2, UploadCloud, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { sileo } from "sileo";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { IconButton } from "@/components/ui/IconButton";
import { useAuth } from "@/features/auth/store";
import { GoLiveDialog } from "@/features/stream/GoLiveDialog";
import { StreamStage } from "@/features/stream/StreamStage";
import { useElementHeight } from "@/hooks/useElementHeight";
import { copyText } from "@/lib/clipboard";
import { EASE_SMOOTH, SPRING_BOUNCY, SPRING_SNAPPY } from "@/lib/motion";
import type { Message, Room, RoomInfo } from "@/shared/chat";
import { ApiError, chatApi } from "../api";
import { removeMessage, ROOMS_QUERY_KEY } from "../cache";
import { useDeleteMessage } from "../hooks/useMessageActions";
import { useMessages } from "../hooks/useMessages";
import { useRealtime } from "../hooks/useRealtime";
import { useUploadProcessor } from "../hooks/useUploadProcessor";
import { useComposer } from "../stores/composer";
import { useRoomUi } from "../stores/room";
import { selectActiveRoom, useWorkspace } from "../stores/workspace";
import { AudioEngine } from "./AudioEngine";
import { ChatBackgroundLayer } from "./ChatBackgroundLayer";
import { ChatHeader } from "./ChatHeader";
import { Composer } from "./Composer";
import { DeleteLeaveDialog } from "./DeleteLeaveDialog";
import { ForwardDialog } from "./ForwardDialog";
import { Lightbox } from "./Lightbox";
import { MessageList, type MessageListHandle } from "./MessageList";
import { EmojiSheet } from "./reactions/EmojiSheet";
import { RoomInfoSheet } from "./RoomInfoSheet";
import { RoomSidebar } from "./RoomSidebar";
import { ListSkeleton } from "./states";
import { UserProfileDialog } from "./UserProfileDialog";

function FloatingJumpButtons({
  bottom,
  onScrollBottom,
  onJumpMention,
}: {
  bottom: number;
  onScrollBottom: () => void;
  onJumpMention: (id: string) => void;
}) {
  const atBottom = useRoomUi((state) => state.atBottom);
  const unread = useRoomUi((state) => state.unread);
  const mentionIds = useRoomUi((state) => state.mentionIds);

  const showDown = !atBottom;
  const showMention = mentionIds.length > 0;

  return (
    <div
      style={{ bottom: bottom + 10 }}
      className="pointer-events-none absolute right-4 z-20 flex flex-col items-center gap-2.5 sm:right-[max(1rem,calc(50%-23rem))]"
    >
      <AnimatePresence>
        {showMention && (
          <motion.button
            key="mention-jump"
            type="button"
            initial={{ opacity: 0, y: 12, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.85 }}
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            transition={SPRING_BOUNCY}
            onClick={() => onJumpMention(mentionIds[0])}
            aria-label={`${mentionIds.length} unread ${mentionIds.length === 1 ? "mention" : "mentions"}, jump to message`}
            className="tg-glass pointer-events-auto relative flex size-11 items-center justify-center rounded-full text-accent-text ring-1 ring-accent/35"
          >
            <AtSign className="size-5" aria-hidden="true" />
            <span className="absolute -top-2 left-1/2 min-w-5 -translate-x-1/2 rounded-full bg-accent px-1.5 py-0.5 text-center text-[10px] font-semibold tabular-nums text-accent-ink shadow-sm">
              {mentionIds.length > 99 ? "99+" : mentionIds.length}
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showDown && (
          <motion.button
            key="scroll-bottom"
            type="button"
            initial={{ opacity: 0, y: 14, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.85 }}
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            transition={SPRING_BOUNCY}
            onClick={onScrollBottom}
            aria-label={unread ? `${unread} unread messages, jump to latest` : "Jump to latest"}
            className="tg-glass pointer-events-auto relative flex size-11 items-center justify-center rounded-full text-ink"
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
    </div>
  );
}

function SelectionActionBar({ room, roomInfo }: { room: Room; roomInfo: RoomInfo }) {
  const { user } = useAuth();
  const selectedIds = useRoomUi((state) => state.selectedIds);
  const clearSelection = useRoomUi((state) => state.clearSelection);
  const openForward = useRoomUi((state) => state.openForward);
  const askBatchDelete = useRoomUi((state) => state.askBatchDelete);
  const { messages } = useMessages(room);

  useEffect(() => {
    if (selectedIds.length === 0) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") clearSelection();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedIds.length, clearSelection]);

  const selectedMessages = useMemo(() => {
    if (selectedIds.length === 0) return [];
    const set = new Set(selectedIds);
    return messages.filter((m) => set.has(m.id));
  }, [messages, selectedIds]);

  const forwardable = useMemo(
    () => selectedMessages.filter((m) => !m.status && !m.stream),
    [selectedMessages],
  );

  const userId = user?.id;
  const isStaff = roomInfo.myRole === "owner" || roomInfo.myRole === "admin";
  const deletable = useMemo(
    () =>
      selectedMessages.filter(
        (m) => !m.status && (isStaff || (!!userId && m.sender.id === userId) || roomInfo.kind === "saved"),
      ),
    [selectedMessages, isStaff, userId, roomInfo.kind],
  );

  const copyable = useMemo(
    () => selectedMessages.filter((m) => Boolean(m.text?.trim())),
    [selectedMessages],
  );

  const copySelected = async () => {
    if (copyable.length === 0) {
      sileo.info({ title: "No text in selected messages" });
      return;
    }
    const payload =
      copyable.length === 1
        ? copyable[0].text
        : copyable.map((m) => `${m.sender.name}: ${m.text}`).join("\n");
    if (await copyText(payload)) {
      sileo.success({
        title: copyable.length === 1 ? "Copied to clipboard" : `Copied ${copyable.length} messages`,
      });
      clearSelection();
    } else {
      sileo.error({ title: "Couldn't access clipboard" });
    }
  };

  if (selectedIds.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 18, scale: 0.97 }}
      transition={SPRING_SNAPPY}
      className="pointer-events-none absolute inset-x-0 bottom-0 z-30 px-2.5 pb-[max(env(safe-area-inset-bottom),12px)] sm:px-4"
    >
      <div className="tg-glass pointer-events-auto mx-auto flex h-[54px] max-w-[740px] items-center justify-between gap-2 rounded-[26px] px-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <IconButton label="Cancel selection" size="icon-sm" onClick={clearSelection}>
            <X aria-hidden="true" />
          </IconButton>
          <span className="truncate text-sm font-semibold tabular-nums text-ink">
            {selectedIds.length} selected
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={forwardable.length === 0}
            onClick={() => openForward(forwardable)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-40"
          >
            <Forward className="size-3.5" aria-hidden="true" />
            <span>Forward</span>
          </button>

          <button
            type="button"
            disabled={copyable.length === 0}
            onClick={() => void copySelected()}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-raised px-3 text-xs font-semibold text-ink transition-colors hover:bg-raised/80 disabled:opacity-40"
          >
            <Copy className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Copy</span>
          </button>

          {deletable.length > 0 && (
            <button
              type="button"
              onClick={() => askBatchDelete(deletable)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-danger-subtle px-3 text-xs font-semibold text-danger transition-colors hover:bg-danger/20"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          )}
        </div>
      </div>
    </motion.div>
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

function BatchDeleteConfirmation({ room }: { room: Room }) {
  const queryClient = useQueryClient();
  const pending = useRoomUi((state) => state.pendingBatchDelete);
  const askBatchDelete = useRoomUi((state) => state.askBatchDelete);
  const clearSelection = useRoomUi((state) => state.clearSelection);

  const count = pending?.length ?? 0;
  const hasAttachments = Boolean(pending?.some((m: Message) => m.attachment));

  const confirmDelete = async () => {
    if (!pending || pending.length === 0) return;
    const ids = pending.map((m) => m.id);
    try {
      const res = await chatApi.deleteBatch(room, ids);
      for (const id of res.deletedIds) {
        removeMessage(queryClient, room, id);
      }
      void queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY });
      clearSelection();
      sileo.success({
        title:
          res.deletedIds.length === 1
            ? "Deleted 1 message"
            : `Deleted ${res.deletedIds.length} messages`,
        description: res.skippedCount > 0 ? `${res.skippedCount} couldn't be deleted.` : undefined,
      });
    } catch (err) {
      sileo.error({
        title: "Couldn't delete messages",
        description: err instanceof ApiError ? err.message : undefined,
      });
    }
  };

  return (
    <ConfirmDialog
      open={count > 0}
      onOpenChange={(open) => !open && askBatchDelete(null)}
      title={count === 1 ? "Delete 1 message?" : `Delete ${count} messages?`}
      description={
        hasAttachments
          ? "Selected messages and their uploaded files will be permanently deleted for everyone in the chat."
          : "Selected messages will be permanently removed for everyone in the chat."
      }
      confirmLabel={count === 1 ? "Delete" : `Delete ${count}`}
      destructive
      onConfirm={() => void confirmDelete()}
    />
  );
}

function hasFiles(event: DragEvent) {
  return [...event.dataTransfer.types].includes("Files");
}

/**
 * Persistent full-screen chat workspace kept mounted across `/chat`, `/r/[code]`, and `/dm/[userId]`.
 * Sidebar, wallpaper, floating glass header/composer, and audio player never unmount on room switch.
 */
function PersistentRoomWorkspace({ activeRoom }: { activeRoom: RoomInfo }) {
  const reducedMotion = useReducedMotion();
  const liveInfo = useRoomUi((state) => (state.roomInfo?.id === activeRoom.id ? state.roomInfo : null));
  const selectionMode = useRoomUi((state) => state.selectedIds.length > 0);
  const info = liveInfo ?? activeRoom;
  const room = info.id;

  // Synchronously switch room UI state before paint without unmounting the shell
  useLayoutEffect(() => {
    useRoomUi.getState().resetForRoom(activeRoom);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRoom.id]);

  // Keep room metadata fresh when authoritative SSR RoomInfo catches up with optimistic click
  useEffect(() => {
    const current = useRoomUi.getState().roomInfo;
    if (current && current.id === activeRoom.id) {
      useRoomUi.getState().setRoomInfo({ ...current, ...activeRoom });
    }
  }, [activeRoom]);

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
  const effectiveBottomInset = selectionMode ? Math.max(composerHeight, 76) : composerHeight;

  return (
    <div className="tg-wallpaper flex h-dvh w-full overflow-hidden">
      <ChatBackgroundLayer />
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
        {/* Anchored glass header — stays steady while inner room identity morphs smoothly */}
        <ChatHeader room={info} onJump={jumpTo} ref={headerRef} />

        {/* Silky GPU-accelerated Morphism message stage (zero horizontal jump, zero layout shift) */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <AnimatePresence initial={false}>
            <motion.div
              key={room}
              initial={reducedMotion ? false : { opacity: 0, scale: 1.012 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={
                reducedMotion
                  ? { opacity: 0 }
                  : {
                      opacity: 0,
                      scale: 0.986,
                      transition: { duration: 0.15, ease: [0.32, 0.72, 0, 1] },
                    }
              }
              transition={{ duration: reducedMotion ? 0 : 0.22, ease: EASE_SMOOTH }}
              className="absolute inset-0 flex min-h-0 flex-col will-change-[transform,opacity]"
            >
              <MessageList
                ref={listRef}
                room={room}
                roomInfo={info}
                topInset={headerHeight}
                bottomInset={effectiveBottomInset}
              />
            </motion.div>
          </AnimatePresence>
        </div>

        <FloatingJumpButtons
          bottom={effectiveBottomInset}
          onScrollBottom={scrollToBottom}
          onJumpMention={jumpTo}
        />

        {/* Anchored floating glass composer — never jumps or remounts on chat switch */}
        <div className={selectionMode ? "pointer-events-none invisible" : undefined}>
          <Composer ref={composerRef} room={room} onSent={() => window.setTimeout(scrollToBottom, 60)} />
        </div>

        <AnimatePresence>
          {selectionMode && <SelectionActionBar room={room} roomInfo={info} />}
        </AnimatePresence>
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
      <BatchDeleteConfirmation room={room} />
      <DeleteLeaveDialog activeRoomId={room} />
      <ForwardDialog room={room} />
      <EmojiSheet room={room} />
      <Lightbox />
      <AudioEngine />
    </div>
  );
}

/**
 * Mounted once in `src/app/(workspace)/layout.tsx`.
 * Keeps the entire chat UI shell alive across route transitions, while allowing
 * non-room views (like RoomPasswordGate or access error screens) to render seamlessly.
 */
export function ChatWorkspaceShell({ children }: { children: ReactNode }) {
  const activeRoom = useWorkspace(selectActiveRoom);
  const { isLoading } = useAuth();

  return (
    <>
      {activeRoom ? (
        isLoading ? (
          <div className="tg-wallpaper flex h-dvh flex-col pt-20">
            <div className="relative z-[1] h-full">
              <ListSkeleton />
            </div>
          </div>
        ) : (
          <PersistentRoomWorkspace activeRoom={activeRoom} />
        )
      ) : null}
      {/* Always mount route children so <ChatRoom> registers its room and gates/errors render directly */}
      {children}
    </>
  );
}

/**
 * Thin route connector rendered by `/chat`, `/r/[code]`, and `/dm/[userId]`.
 * Registers the server-resolved room into the persistent WorkspaceLayout shell.
 */
export default function ChatRoom({ room }: { room: RoomInfo }) {
  const activeRoom = useWorkspace(selectActiveRoom);

  useLayoutEffect(() => {
    useWorkspace.getState().registerRoom(room);
    return () => {
      useWorkspace.getState().unregisterRoom();
    };
  }, [room]);

  // During initial SSR before hydration registers the room, render a clean non-blank wallpaper frame
  if (!activeRoom) {
    return (
      <div className="tg-wallpaper flex h-dvh flex-col pt-20">
        <div className="relative z-[1] h-full">
          <ListSkeleton />
        </div>
      </div>
    );
  }

  return null;
}
