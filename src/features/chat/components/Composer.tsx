"use client";

import { Check, ClipboardPaste, Crown, Mic, Paperclip, Pencil, Reply, Shield, Smile, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Popover } from "radix-ui";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { sileo } from "sileo";
import { EmojiText } from "@/components/ui/AppleEmoji";
import { Avatar } from "@/components/ui/Avatar";
import { IconButton } from "@/components/ui/IconButton";
import { useAuth } from "@/features/auth/store";
import { useCoarsePointer } from "@/hooks/useMediaQuery";
import { canReadClipboard, vibrate } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { SPRING_BOUNCY, SPRING_SNAPPY, TRANSITION_COLLAPSE } from "@/lib/motion";
import { LIMITS, type Member, type Room } from "@/shared/chat";
import { fileKind, formatBytes } from "@/shared/files";
import { createId } from "@/shared/id";
import { toReplyPreview, useEditMessage, useSend } from "../hooks/useMessageActions";
import { useTypingEmitter } from "../hooks/useTypingEmitter";
import { RecorderError, useVoiceRecorder } from "../hooks/useVoiceRecorder";
import type { StagedFile } from "../files";
import { useComposer } from "../stores/composer";
import { useRoomUi } from "../stores/room";
import { useUploads } from "../stores/uploads";
import { KIND_LABEL, KindIcon } from "./attachments/kind";
import { EmojiInput, type EmojiInputHandle } from "./EmojiInput";
import { EmojiPanel } from "./reactions/EmojiPanel";
import {Clips} from "./Clips"
import { popoverClass } from "./reactions/ReactionPopover";
import { VoiceRecorderBar } from "./VoiceRecorderBar";

const EMPTY: StagedFile[] = [];

function PaperPlaneIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M21.4 3.7 3.2 10.8c-.84.33-.81 1.52.04 1.8l4.52 1.5 1.72 5.05c.27.79 1.3.98 1.85.34l2.44-2.85 4.3 3.18c.67.5 1.63.14 1.82-.68L22.34 5.2c.18-1-.81-1.78-1.54-1.26Z"
        fill="currentColor"
      />
    </svg>
  );
}

function EditBar({ room, onCancel }: { room: Room; onCancel: () => void }) {
  const editing = useComposer((state) => state.editing[room]);

  return (
    <AnimatePresence initial={false}>
      {editing && (
        <motion.div
          key="edit"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={TRANSITION_COLLAPSE}
          className="overflow-hidden"
        >
          <div className="flex items-center gap-2.5 border-b border-line px-3.5 py-2">
            <Pencil className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
            <span className="w-[2.5px] self-stretch rounded-full bg-accent" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-accent-text">Edit message</p>
              <p className="truncate text-xs text-muted" dir="auto">
                <EmojiText text={editing.text} emojiSize={14} />
              </p>
            </div>
            <IconButton label="Cancel editing" size="icon-sm" onClick={onCancel}>
              <X aria-hidden="true" />
            </IconButton>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ReplyBar({ room }: { room: Room }) {
  const replyTo = useComposer((state) => state.replyTo[room]);
  const setReplyTo = useComposer((state) => state.setReplyTo);

  return (
    <AnimatePresence initial={false}>
      {replyTo && (
        <motion.div
          key="reply"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={TRANSITION_COLLAPSE}
          className="overflow-hidden"
        >
          <div className="flex items-center gap-2.5 border-b border-line px-3.5 py-2">
            <Reply className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
            <span className="w-[2.5px] self-stretch rounded-full bg-accent" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-accent-text">Reply to {replyTo.sender.name}</p>
              <p className="truncate text-xs text-muted" dir="auto">
                {replyTo.text ? (
                  <EmojiText text={replyTo.text} emojiSize={14} />
                ) : replyTo.attachment ? (
                  `${KIND_LABEL[replyTo.attachment.kind]} · ${replyTo.attachment.fileName}`
                ) : (
                  ""
                )}
              </p>
            </div>
            <IconButton label="Cancel reply" size="icon-sm" onClick={() => setReplyTo(room, undefined)}>
              <X aria-hidden="true" />
            </IconButton>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function AttachmentTray({ room }: { room: Room }) {
  const staged = useComposer((state) => state.staged[room] ?? EMPTY);
  const unstage = useComposer((state) => state.unstage);
  const total = staged.reduce((sum, item) => sum + item.file.size, 0);

  return (
    <AnimatePresence initial={false}>
      {staged.length > 0 && (
        <motion.div
          key="tray"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={TRANSITION_COLLAPSE}
          className="overflow-hidden"
        >
          <div className="border-b border-line">
            <div className="flex gap-2 overflow-x-auto px-3 py-2">
              <AnimatePresence initial={false}>
                {staged.map((item) => {
                  const kind = fileKind(item.file.name, item.file.type);
                  return (
                    <motion.div
                      key={item.id}
                      layout
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      transition={SPRING_BOUNCY}
                      className="group/chip relative flex h-14 shrink-0 items-center gap-2.5 overflow-hidden rounded-xl border border-line bg-input-pill pr-3"
                      title={item.file.name}
                    >
                      {item.previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.previewUrl} alt="" className="h-full w-14 object-cover" />
                      ) : (
                        <span className="flex h-full w-12 items-center justify-center bg-accent-subtle text-accent-text">
                          <KindIcon kind={kind} className="size-4" />
                        </span>
                      )}
                      <span className="flex min-w-0 max-w-36 flex-col">
                        <span className="truncate text-xs font-medium text-ink" dir="auto">
                          {item.file.name}
                        </span>
                        <span className="text-[11px] tabular-nums text-subtle">{formatBytes(item.file.size)}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => unstage(room, item.id)}
                        aria-label={`Remove ${item.file.name}`}
                        className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-ink/80 text-canvas transition-colors hover:bg-danger hover:text-white"
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
            {staged.length > 1 && (
              <p className="px-3.5 pb-2 text-[11px] tabular-nums text-subtle">
                {staged.length} files · {formatBytes(total)} · caption goes with the first file
              </p>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Composer({
  room,
  onSent,
  ref,
}: {
  room: Room;
  onSent: () => void;
  ref?: Ref<HTMLDivElement>;
}) {
  const draft = useComposer((state) => state.drafts[room] ?? "");
  const editing = useComposer((state) => state.editing[room]);
  const staged = useComposer((state) => state.staged[room] ?? EMPTY);
  const focusSignal = useComposer((state) => state.focusSignal);
  const roomKind = useRoomUi((state) => state.roomInfo?.kind);
  const members = useRoomUi((state) => state.members);
  const { user } = useAuth();
  const coarsePointer = useCoarsePointer();
  const send = useSend(room);
  const editMutation = useEditMessage(room);
  const emitTyping = useTypingEmitter(room);
  const inputRef = useRef<EmojiInputHandle>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [clipboardAvailable] = useState(canReadClipboard);

  const canMention = roomKind === "group" || roomKind === "lounge";
  const mentionCandidates = useMemo<Member[]>(() => {
    if (!canMention || mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return members
      .filter((m) => m.id !== user?.id)
      .filter((m) => !q || m.username.toLowerCase().includes(q) || m.name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [canMention, mentionQuery, members, user?.id]);

  const mentionOpen = mentionCandidates.length > 0;
  const safeMentionIndex = mentionOpen ? Math.min(mentionIndex, mentionCandidates.length - 1) : 0;

  const pickMention = (member: Member) => {
    inputRef.current?.insertMention(member.username);
    setMentionQuery(null);
    setMentionIndex(0);
  };

  const handleMentionKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!mentionOpen) return false;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setMentionIndex((prev) => (prev + 1) % mentionCandidates.length);
      return true;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setMentionIndex((prev) => (prev - 1 + mentionCandidates.length) % mentionCandidates.length);
      return true;
    }
    if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      pickMention(mentionCandidates[safeMentionIndex]);
      return true;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setMentionQuery(null);
      return true;
    }
    return false;
  };

  const trimmed = draft.trim();
  const canSend = editing ? trimmed.length > 0 : trimmed.length > 0 || staged.length > 0;
  const tooLong = draft.length > LIMITS.maxTextLength;

  const cancelEditing = () => {
    const composer = useComposer.getState();
    composer.setEditing(room, undefined);
    composer.setDraft(room, "");
    inputRef.current?.clear();
  };

  const sendVoice = async () => {
    const recording = await recorder.stop();
    if (!recording) {
      sileo.info({
        title: "Too short",
        description: "Hold on a little longer to record a voice message.",
      });
      return;
    }
    vibrate(12);
    const composer = useComposer.getState();
    useUploads.getState().enqueueVoice(room, {
      id: createId(),
      ...recording,
      replyTo: composer.replyTo[room],
    });
    composer.setReplyTo(room, undefined);
    onSent();
  };

  const recorder = useVoiceRecorder({
    onLimitReached: () => {
      sileo.info({
        title: "Voice message sent",
        description: "Recordings are limited to 15 minutes.",
      });
      void sendVoice();
    },
  });
  const recording = recorder.state !== "idle";

  const startVoice = async () => {
    try {
      vibrate(10);
      await recorder.start();
    } catch (error) {
      sileo.error({
        title: "Can't record",
        description:
          error instanceof RecorderError ? error.message : "Something went wrong with the microphone.",
      });
    }
  };

  const cancelRecording = recorder.cancel;
  useEffect(() => {
    if (!recording) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") cancelRecording();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [recording, cancelRecording]);

  useEffect(() => {
    if (recorder.state !== "recording") return;
    emitTyping("recording");
    const keepAlive = window.setInterval(() => emitTyping("recording"), 3_000);
    return () => window.clearInterval(keepAlive);
  }, [recorder.state, emitTyping]);

  useEffect(() => {
    if (focusSignal > 0) inputRef.current?.focus({ preventScroll: true });
  }, [focusSignal]);

  useEffect(() => {
    if (!coarsePointer) inputRef.current?.focus({ preventScroll: true });
  }, [coarsePointer, room]);

  const submit = () => {
    if (!canSend) return;
    if (tooLong) {
      sileo.error({
        title: "Message too long",
        description: `Messages can be up to ${LIMITS.maxTextLength.toLocaleString()} characters.`,
      });
      return;
    }
    const composer = useComposer.getState();

    if (editing) {
      if (trimmed !== editing.text) {
        editMutation.mutate({ id: editing.id, text: trimmed });
      }
      composer.setEditing(room, undefined);
      composer.setDraft(room, "");
      inputRef.current?.clear();
      if (!coarsePointer) inputRef.current?.focus({ preventScroll: true });
      return;
    }

    const replyTo = composer.replyTo[room];
    if (staged.length > 0) {
      useUploads.getState().enqueue(room, staged, { caption: trimmed || undefined, replyTo });
      composer.clearStaged(room, { release: false });
    } else {
      send({ text: trimmed, replyTo: toReplyPreview(replyTo) });
    }
    composer.setDraft(room, "");
    inputRef.current?.clear();
    composer.setReplyTo(room, undefined);
    onSent();
    if (!coarsePointer && !emojiOpen) inputRef.current?.focus({ preventScroll: true });
  };

  const handleEscape = () => {
    if (emojiOpen) {
      setEmojiOpen(false);
    } else if (editing) {
      cancelEditing();
    } else if (useComposer.getState().replyTo[room]) {
      useComposer.getState().setReplyTo(room, undefined);
    }
  };

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        inputRef.current?.insertText(text, { focus: true });
      } else {
        inputRef.current?.focus({ preventScroll: true });
      }
    } catch {
      sileo.error({ title: "Clipboard access was blocked" });
    }
  };

  /** Inserts an Apple iOS emoji into the input WITHOUT closing the emoji panel. */
  const insertEmoji = (emoji: string) => {
    if (inputRef.current) {
      inputRef.current.insertEmoji(emoji, { focus: false });
    } else {
      useComposer.getState().setDraft(room, (previous) => previous + emoji);
    }
    if (!editing) emitTyping();
  };

  const actionKey = editing ? "save" : canSend || recording ? "send" : "mic";

  return (
    <div
      ref={ref}
      className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-2.5 pb-[max(env(safe-area-inset-bottom),10px)] pt-2 sm:px-4"
    >
      <div className="pointer-events-auto relative mx-auto max-w-[740px]">
        {/* Group @mention autocomplete popup */}
        <AnimatePresence>
          {mentionOpen && (
            <motion.div
              key="mention-popup"
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={SPRING_SNAPPY}
              role="listbox"
              aria-label="Tag a group member"
              className="tg-menu absolute inset-x-0 bottom-full mb-2 max-h-60 overflow-y-auto overscroll-contain rounded-[20px] p-1.5"
            >
              <p className="px-2.5 pb-1 pt-0.5 text-[11px] font-medium text-subtle">Tag someone in this room</p>
              {mentionCandidates.map((member, index) => {
                const active = index === safeMentionIndex;
                return (
                  <button
                    key={member.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onMouseDown={(event) => {
                      // Prevent editor blur so caret stays intact
                      event.preventDefault();
                      pickMention(member);
                    }}
                    onMouseEnter={() => setMentionIndex(index)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-[14px] px-2.5 py-2 text-left transition-colors",
                      active ? "bg-accent-subtle text-ink" : "text-ink hover:bg-raised/80",
                    )}
                  >
                    <span className="relative shrink-0">
                      <Avatar name={member.name} src={member.avatarUrl} className="size-8 text-[11px]" />
                      {member.online && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0 right-0 size-2.5 rounded-full bg-online ring-2 ring-surface"
                        />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-ink" dir="auto">
                          {member.name}
                        </span>
                        {member.role === "owner" && <Crown className="size-3 shrink-0 text-warning" aria-hidden="true" />}
                        {member.role === "admin" && <Shield className="size-3 shrink-0 text-accent-text" aria-hidden="true" />}
                      </span>
                      <span className="block truncate text-xs text-accent-text">@{member.username}</span>
                    </span>
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        <div
          className={cn(
            "tg-glass overflow-hidden rounded-[26px] transition-[border-color] duration-150 focus-within:border-accent/50",
            tooLong && "!border-danger",
          )}
        >
          <EditBar room={room} onCancel={cancelEditing} />
          <ReplyBar room={room} />
          <AttachmentTray room={room} />

          <AnimatePresence mode="wait" initial={false}>
            {recording ? (
              <VoiceRecorderBar
                key="recorder"
                state={recorder.state}
                elapsed={recorder.elapsed}
                levels={recorder.levels}
                onCancel={recorder.cancel}
                onTogglePause={recorder.togglePause}
                onSend={() => void sendVoice()}
              />
            ) : (
              <motion.div
                key="input"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.1 }}
                className="flex items-end gap-1 p-1.5"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  hidden
                  onChange={(event) => {
                    if (event.target.files) useComposer.getState().addFiles(room, event.target.files);
                    event.target.value = "";
                  }}
                />
                {!editing && (
                  <IconButton label="Attach files" onClick={() => fileInputRef.current?.click()} className="text-muted">
                    <Paperclip aria-hidden="true" />
                  </IconButton>
                )}

                <EmojiInput
                  ref={inputRef}
                  value={draft}
                  onChange={(next) => {
                    useComposer.getState().setDraft(room, next);
                    if (next.trim() && !editing) emitTyping();
                  }}
                  onSubmit={submit}
                  onEscape={handleEscape}
                  onKeyDownIntercept={handleMentionKeyDown}
                  onMentionQuery={
                    canMention
                      ? (q) => {
                          setMentionQuery(q);
                          setMentionIndex(0);
                        }
                      : undefined
                  }
                  onPasteFiles={(files) => useComposer.getState().addFiles(room, files)}
                  coarsePointer={coarsePointer}
                  placeholder={editing ? "Edit message…" : staged.length > 0 ? "Add a caption…" : "Message"}
                  ariaLabel={editing ? "Edit message" : "Message"}
                />

                {!draft && !editing && clipboardAvailable && staged.length === 0 && (
                  <IconButton label="Paste from clipboard" onClick={pasteFromClipboard} className="text-muted">
                    <ClipboardPaste aria-hidden="true" />
                  </IconButton>
                )}

                <Popover.Root open={emojiOpen} onOpenChange={setEmojiOpen}>
                  <Popover.Trigger asChild>
                    <IconButton
                      label="Emoji"
                      tooltip={!emojiOpen}
                      aria-pressed={emojiOpen}
                      className={cn(
                        "text-muted",
                        emojiOpen && "bg-accent-subtle text-accent-text hover:bg-accent-subtle hover:text-accent-text",
                      )}
                    >
                      <Smile aria-hidden="true" />
                    </IconButton>
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content
                      side="top"
                      align="end"
                      sideOffset={12}
                      collisionPadding={12}
                      className={popoverClass}
                      onFocusOutside={(event) => event.preventDefault()}
                      onCloseAutoFocus={(event) => {
                        if (!coarsePointer) {
                          event.preventDefault();
                          inputRef.current?.focus({ preventScroll: true });
                        }
                      }}
                    >
                      <Clips select={file=>{useComposer.getState().addFiles(room,[file]);setEmojiOpen(false)}}><EmojiPanel onSelect={insertEmoji} autoFocus={!coarsePointer} /></Clips>
                    </Popover.Content>
                  </Popover.Portal>
                </Popover.Root>

                <motion.button
                  type="button"
                  onClick={editing || canSend ? submit : () => void startVoice()}
                  disabled={editing && !canSend}
                  aria-label={
                    editing
                      ? "Save changes"
                      : !canSend
                        ? "Record voice message"
                        : staged.length > 0
                          ? `Send ${staged.length} file${staged.length > 1 ? "s" : ""}`
                          : "Send message"
                  }
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.9 }}
                  transition={SPRING_SNAPPY}
                  className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink transition-colors duration-150 hover:bg-accent-hover disabled:opacity-45"
                >
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={actionKey}
                      initial={{ scale: 0.45, opacity: 0, rotate: actionKey === "send" ? -28 : 24 }}
                      animate={{ scale: 1, opacity: 1, rotate: 0 }}
                      exit={{ scale: 0.45, opacity: 0, rotate: actionKey === "send" ? 20 : -20 }}
                      transition={SPRING_SNAPPY}
                      className="flex"
                    >
                      {actionKey === "save" ? (
                        <Check className="size-[18px]" aria-hidden="true" />
                      ) : actionKey === "send" ? (
                        <PaperPlaneIcon className="size-[18px] -translate-x-[0.5px]" />
                      ) : (
                        <Mic className="size-[18px]" aria-hidden="true" />
                      )}
                    </motion.span>
                  </AnimatePresence>
                  {!editing && staged.length > 1 && (
                    <span className="absolute -right-1 -top-1 flex size-4.5 items-center justify-center rounded-full bg-ink text-[10px] font-semibold tabular-nums text-canvas">
                      {staged.length}
                    </span>
                  )}
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
