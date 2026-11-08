"use client";

import {
  ArrowUp,
  ClipboardPaste,
  Mic,
  Paperclip,
  Reply,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type Ref,
} from "react";
import TextareaAutosize from "react-textarea-autosize";
import { sileo } from "sileo";
import { IconButton } from "@/components/ui/IconButton";
import { useCoarsePointer } from "@/hooks/useMediaQuery";
import { canReadClipboard, vibrate } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { LIMITS, type Room } from "@/shared/chat";
import { fileKind, formatBytes } from "@/shared/files";
import { createId } from "@/shared/id";
import { toReplyPreview, useSend } from "../hooks/useMessageActions";
import { useTypingEmitter } from "../hooks/useTypingEmitter";
import { RecorderError, useVoiceRecorder } from "../hooks/useVoiceRecorder";
import { VoiceRecorderBar } from "./VoiceRecorderBar";
import type { StagedFile } from "../files";
import { useComposer } from "../stores/composer";
import { useUploads } from "../stores/uploads";
import { KIND_LABEL, KindIcon } from "./attachments/kind";

const EMPTY: StagedFile[] = [];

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
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="overflow-hidden"
        >
          <div className="flex items-center gap-3 px-3 pb-1 pt-2.5">
            <Reply className="ml-1 size-4 shrink-0 text-accent" />
            <div className="min-w-0 flex-1 border-l-2 border-accent/80 pl-3">
              <p className="truncate text-xs font-semibold text-accent">
                Replying to {replyTo.sender.name}
              </p>
              <p className="truncate text-[13px] text-muted" dir="auto">
                {replyTo.text ||
                  (replyTo.attachment
                    ? `${KIND_LABEL[replyTo.attachment.kind]} · ${replyTo.attachment.fileName}`
                    : "")}
              </p>
            </div>
            <IconButton
              label="Cancel reply"
              size="icon-sm"
              onClick={() => setReplyTo(room, undefined)}
            >
              <X />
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
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="overflow-hidden"
        >
          <div className="flex gap-2 overflow-x-auto px-2.5 pb-1 pt-2.5 ">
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
                    className="group/chip relative flex h-16 shrink-0 items-center gap-2.5 overflow-hidden rounded-2xl bg-white/[0.05] pr-3 ring-1 ring-inset ring-line"
                    title={item.file.name}
                  >
                    {item.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.previewUrl}
                        alt=""
                        className="h-full w-16 object-cover"
                      />
                    ) : (
                      <span className="flex h-full w-14 items-center justify-center bg-accent/10">
                        <KindIcon kind={kind} className="size-5 text-accent" />
                      </span>
                    )}
                    <span className="flex min-w-0 max-w-36 flex-col">
                      <span className="truncate text-xs font-medium" dir="auto">
                        {item.file.name}
                      </span>
                      <span className="text-[11px] text-muted">
                        {formatBytes(item.file.size)}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => unstage(room, item.id)}
                      aria-label={`Remove ${item.file.name}`}
                      className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-black/70 text-white opacity-90 transition hover:bg-danger"
                    >
                      <X className="size-3" />
                    </button>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
          {staged.length > 1 && (
            <p className="px-4 pb-0.5 text-[11px] text-subtle">
              {staged.length} files · {formatBytes(total)} · caption goes with
              the first file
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
  const staged = useComposer((state) => state.staged[room] ?? EMPTY);
  const focusSignal = useComposer((state) => state.focusSignal);
  const coarsePointer = useCoarsePointer();
  const send = useSend(room);
  const emitTyping = useTypingEmitter(room);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [clipboardAvailable] = useState(canReadClipboard);

  const trimmed = draft.trim();
  const canSend = trimmed.length > 0 || staged.length > 0;
  const tooLong = draft.length > LIMITS.maxTextLength;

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
    useUploads
      .getState()
      .enqueueVoice(room, {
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
          error instanceof RecorderError
            ? error.message
            : "Something went wrong with the microphone.",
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
    const replyTo = composer.replyTo[room];

    if (staged.length > 0) {
      useUploads
        .getState()
        .enqueue(room, staged, { caption: trimmed || undefined, replyTo });
      composer.clearStaged(room, { release: false });
    } else {
      send({ text: trimmed, replyTo: toReplyPreview(replyTo) });
    }
    composer.setDraft(room, "");
    composer.setReplyTo(room, undefined);
    onSent();
    if (!coarsePointer) textareaRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (
      event.key === "Enter" &&
      (event.ctrlKey || event.metaKey || (!event.shiftKey && !coarsePointer))
    ) {
      event.preventDefault();
      submit();
    } else if (event.key === "Escape" && useComposer.getState().replyTo[room]) {
      useComposer.getState().setReplyTo(room, undefined);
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
      if (text.trim())
        useComposer.getState().setDraft(room, (previous) => previous + text);
      textareaRef.current?.focus();
    } catch {
      sileo.error({ title: "Clipboard access was blocked" });
    }
  };

  return (
    <div
      ref={ref}
      className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-canvas via-canvas/85 to-transparent px-2 pb-safe pt-8 sm:px-4"
    >
      <div className="pointer-events-auto mx-auto max-w-3xl">
        <div
          className={cn(
            "glass rounded-[26px] shadow-[0_16px_48px_-16px_rgb(0_0_0/0.9)] ring-1 ring-line-strong transition-[box-shadow] duration-300 focus-within:ring-accent/35",
            tooLong && "ring-danger/60 focus-within:ring-danger/60",
          )}
        >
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
                transition={{ duration: 0.12 }}
                className="flex items-end gap-1 p-1.5"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  hidden
                  onChange={(event) => {
                    if (event.target.files)
                      useComposer.getState().addFiles(room, event.target.files);
                    event.target.value = "";
                  }}
                />
                <IconButton
                  label="Attach files"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-muted"
                >
                  <Paperclip />
                </IconButton>

                <TextareaAutosize
                  ref={textareaRef}
                  value={draft}
                  onChange={(event) => {
                    useComposer.getState().setDraft(room, event.target.value);
                    if (event.target.value.trim()) emitTyping();
                  }}
                  onKeyDown={onKeyDown}
                  onPaste={onPaste}
                  minRows={1}
                  maxRows={8}
                  dir="auto"
                  enterKeyHint={coarsePointer ? "enter" : "send"}
                  placeholder={staged.length > 0 ? "Add a caption…" : "Message"}
                  aria-label="Message"
                  className="min-h-10 flex-1 resize-none bg-transparent px-1.5 py-2 text-[15px] leading-6 outline-none placeholder:text-subtle"
                />

                {!draft && clipboardAvailable && staged.length === 0 && (
                  <IconButton
                    label="Paste from clipboard"
                    onClick={pasteFromClipboard}
                    className="text-muted"
                  >
                    <ClipboardPaste />
                  </IconButton>
                )}

                <motion.button
                  type="button"
                  onClick={canSend ? submit : () => void startVoice()}
                  aria-label={
                    !canSend
                      ? "Record voice message"
                      : staged.length > 0
                        ? `Send ${staged.length} file${staged.length > 1 ? "s" : ""}`
                        : "Send message"
                  }
                  whileTap={{ scale: 0.9 }}
                  className={cn(
                    "relative flex size-10 shrink-0 items-center justify-center rounded-full transition-colors duration-200",
                    canSend
                      ? "bg-accent text-accent-ink shadow-[0_6px_20px_-6px_var(--color-accent)]"
                      : "bg-white/[0.07] text-ink hover:bg-white/[0.12]",
                  )}
                >
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={canSend ? "send" : "mic"}
                      initial={{
                        scale: 0.4,
                        opacity: 0,
                        rotate: canSend ? -45 : 45,
                      }}
                      animate={{ scale: 1, opacity: 1, rotate: 0 }}
                      exit={{ scale: 0.4, opacity: 0 }}
                      transition={{
                        type: "spring",
                        stiffness: 600,
                        damping: 30,
                      }}
                      className="flex"
                    >
                      {canSend ? (
                        <ArrowUp className="size-5" strokeWidth={2.5} />
                      ) : (
                        <Mic className="size-5" />
                      )}
                    </motion.span>
                  </AnimatePresence>
                  {staged.length > 1 && (
                    <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-ink text-[10px] font-bold text-canvas">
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
