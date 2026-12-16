"use client";

import { Check, ClipboardPaste, Mic, Paperclip, Pencil, Reply, Smile, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Popover } from "radix-ui";
import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type Ref } from "react";
import TextareaAutosize from "react-textarea-autosize";
import { sileo } from "sileo";
import { IconButton } from "@/components/ui/IconButton";
import { useCoarsePointer } from "@/hooks/useMediaQuery";
import { canReadClipboard, vibrate } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { SPRING_BOUNCY, SPRING_SNAPPY, TRANSITION_COLLAPSE } from "@/lib/motion";
import { LIMITS, type Room } from "@/shared/chat";
import { fileKind, formatBytes } from "@/shared/files";
import { createId } from "@/shared/id";
import { toReplyPreview, useEditMessage, useSend } from "../hooks/useMessageActions";
import { useTypingEmitter } from "../hooks/useTypingEmitter";
import { RecorderError, useVoiceRecorder } from "../hooks/useVoiceRecorder";
import type { StagedFile } from "../files";
import { useComposer } from "../stores/composer";
import { useUploads } from "../stores/uploads";
import { KIND_LABEL, KindIcon } from "./attachments/kind";
import { EmojiPanel } from "./reactions/EmojiPanel";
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
          className="overflow-hidden border-b border-line"
        >
          <div className="flex items-center gap-2.5 px-3.5 py-2">
            <Pencil className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
            <span className="w-[2.5px] self-stretch rounded-full bg-accent" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-accent-text">Edit message</p>
              <p className="truncate text-xs text-muted" dir="auto">
                {editing.text}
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
          className="overflow-hidden border-b border-line"
        >
          <div className="flex items-center gap-2.5 px-3.5 py-2">
            <Reply className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
            <span className="w-[2.5px] self-stretch rounded-full bg-accent" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-accent-text">Reply to {replyTo.sender.name}</p>
              <p className="truncate text-xs text-muted" dir="auto">
                {replyTo.text ||
                  (replyTo.attachment
                    ? `${KIND_LABEL[replyTo.attachment.kind]} · ${replyTo.attachment.fileName}`
                    : "")}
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
          className="overflow-hidden border-b border-line"
        >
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
  const coarsePointer = useCoarsePointer();
  const send = useSend(room);
  const editMutation = useEditMessage(room);
  const emitTyping = useTypingEmitter(room);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ignoreNextNewline = useRef(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [clipboardAvailable] = useState(canReadClipboard);

  const trimmed = draft.trim();
  const canSend = editing ? trimmed.length > 0 : trimmed.length > 0 || staged.length > 0;
  const tooLong = draft.length > LIMITS.maxTextLength;

  const cancelEditing = () => {
    const composer = useComposer.getState();
    composer.setEditing(room, undefined);
    composer.setDraft(room, "");
    if (textareaRef.current) textareaRef.current.value = "";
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
    if (focusSignal > 0) textareaRef.current?.focus({ preventScroll: true });
  }, [focusSignal]);

  useEffect(() => {
    if (!coarsePointer) textareaRef.current?.focus({ preventScroll: true });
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
      if (textareaRef.current) textareaRef.current.value = "";
      if (!coarsePointer) textareaRef.current?.focus();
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
    if (textareaRef.current) textareaRef.current.value = "";
    composer.setReplyTo(room, undefined);
    onSent();
    if (!coarsePointer) textareaRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey || (!event.shiftKey && !coarsePointer))) {
      event.preventDefault();
      ignoreNextNewline.current = true;
      window.setTimeout(() => {
        ignoreNextNewline.current = false;
      }, 60);
      submit();
    } else if (event.key === "Enter" && !event.shiftKey && !canSend) {
      event.preventDefault();
    } else if (event.key === "Escape") {
      if (editing) cancelEditing();
      else if (useComposer.getState().replyTo[room]) useComposer.getState().setReplyTo(room, undefined);
    }
  };

  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = [...event.clipboardData.items]
      .filter((item) => item.kind === "file")
      .map((item) => item.getAsFile())
      .filter((file): file is File => !!file);
    if (files.length === 0) return;
    event.preventDefault();
    useComposer.getState().addFiles(room, files);
  };

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) useComposer.getState().setDraft(room, (previous) => previous + text);
      textareaRef.current?.focus();
    } catch {
      sileo.error({ title: "Clipboard access was blocked" });
    }
  };

  const insertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      useComposer.getState().setDraft(room, (previous) => previous + emoji);
      return;
    }
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + emoji + draft.slice(end);
    useComposer.getState().setDraft(room, next);
    setEmojiOpen(false);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = start + emoji.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const actionKey = editing ? "save" : canSend || recording ? "send" : "mic";

  return (
    <div
      ref={ref}
      className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-2.5 pb-[max(env(safe-area-inset-bottom),10px)] pt-2 sm:px-4"
    >
      <div className="pointer-events-auto mx-auto max-w-[740px]">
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

                <TextareaAutosize
                  ref={textareaRef}
                  name="message"
                  value={draft}
                  onChange={(event) => {
                    const next = event.target.value;
                    if ((ignoreNextNewline.current && next.trim() === "") || (draft === "" && next === "\n")) {
                      event.target.value = "";
                      ignoreNextNewline.current = false;
                      return;
                    }
                    useComposer.getState().setDraft(room, next);
                    if (next.trim() && !editing) emitTyping();
                  }}
                  onKeyDown={onKeyDown}
                  onPaste={onPaste}
                  minRows={1}
                  maxRows={7}
                  dir="auto"
                  enterKeyHint={coarsePointer ? "enter" : "send"}
                  placeholder={editing ? "Edit message…" : staged.length > 0 ? "Add a caption…" : "Message"}
                  aria-label={editing ? "Edit message" : "Message"}
                  className="min-h-9 flex-1 resize-none bg-transparent px-1 py-1.5 text-[15px] leading-6 text-ink outline-none placeholder:text-subtle"
                />

                {!draft && !editing && clipboardAvailable && staged.length === 0 && (
                  <IconButton label="Paste from clipboard" onClick={pasteFromClipboard} className="text-muted">
                    <ClipboardPaste aria-hidden="true" />
                  </IconButton>
                )}

                <Popover.Root open={emojiOpen} onOpenChange={setEmojiOpen}>
                  <Popover.Trigger asChild>
                    <IconButton label="Emoji" tooltip={!emojiOpen} className="text-muted">
                      <Smile aria-hidden="true" />
                    </IconButton>
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content side="top" align="end" sideOffset={12} collisionPadding={12} className={popoverClass}>
                      <EmojiPanel onSelect={insertEmoji} autoFocus={!coarsePointer} />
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
