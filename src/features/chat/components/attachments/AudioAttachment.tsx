"use client";

import { Pause, Play } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import type { Attachment } from "@/shared/chat";
import { formatBytes, formatDuration } from "@/shared/files";
import { Avatar } from "@/components/ui/Avatar";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";
import { SPRING_BOUNCY, SPRING_SNAPPY } from "@/lib/motion";
import { useAudio, type Track } from "../../stores/audio";
import { Waveform } from "./Waveform";

export function AudioAttachment({
  messageId,
  attachment,
  sender,
  mine,
  meta,
}: {
  messageId: string;
  attachment: Attachment;
  sender: string;
  mine?: boolean;
  meta?: ReactNode;
}) {
  const active = useAudio((state) => state.track?.id === messageId);
  const playing = useAudio((state) => state.track?.id === messageId && state.playing);
  const buffering = useAudio((state) => state.track?.id === messageId && state.buffering);
  const currentTime = useAudio((state) => (state.track?.id === messageId ? state.currentTime : 0));
  const liveDuration = useAudio((state) => (state.track?.id === messageId ? state.duration : 0));
  const rate = useAudio((state) => state.rate);
  const duration = (Number.isFinite(liveDuration) && liveDuration) || attachment.duration || 0;
  const voice = !!attachment.voice;

  const track: Track = {
    id: messageId,
    src: attachment.url,
    title: voice ? `Voice message from ${sender}` : attachment.fileName,
    artist: sender,
    size: attachment.size,
    duration: attachment.duration,
  };

  const toggle = () => useAudio.getState().toggle(track);
  const elapsed = active ? currentTime : 0;

  return (
    <div
      className="flex w-[min(18.5rem,68vw)] max-w-full items-center gap-3 px-2.5 py-2 pr-3"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="relative shrink-0">
        <motion.button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause" : voice ? "Play voice message" : "Play"}
          whileTap={{ scale: 0.9 }}
          transition={SPRING_SNAPPY}
          className={cn(
            "flex size-[42px] items-center justify-center rounded-full transition-colors duration-150",
            mine
              ? "bg-white text-accent hover:bg-white/92"
              : "bg-accent text-accent-ink hover:bg-accent-hover",
          )}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={buffering ? "loading" : playing ? "pause" : "play"}
              initial={{ scale: 0.55, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.55, opacity: 0 }}
              transition={SPRING_SNAPPY}
              className="flex"
            >
              {buffering ? (
                <Spinner className="size-4" />
              ) : playing ? (
                <Pause className="size-[18px] fill-current" aria-hidden="true" />
              ) : (
                <Play className="ml-0.5 size-[18px] fill-current" aria-hidden="true" />
              )}
            </motion.span>
          </AnimatePresence>
        </motion.button>
        {voice && !mine && (
          <span className="absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full ring-2 ring-bubble-other">
            <Avatar name={sender} className="size-4 text-[7px]" />
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <Waveform
          seed={messageId}
          peaks={attachment.waveform}
          progress={duration ? elapsed / duration : 0}
          mine={mine}
          onSeek={active && duration ? (fraction) => useAudio.getState().seek(fraction * duration) : undefined}
        />
        <div
          className={cn(
            "mt-1 flex items-center justify-between gap-2 text-[11.5px] tabular-nums leading-none",
            mine ? "text-white/80" : "text-subtle",
          )}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <span className={cn(active && (mine ? "font-medium text-white" : "font-medium text-accent-text"))}>
              {active ? formatDuration(currentTime) : duration ? formatDuration(duration) : "--:--"}
            </span>
            {voice && !active && (
              <span
                aria-hidden="true"
                className={cn("size-1.5 shrink-0 rounded-full", mine ? "bg-white/85" : "bg-accent")}
              />
            )}
            <AnimatePresence initial={false}>
              {active && (
                <motion.button
                  key="speed"
                  type="button"
                  initial={{ scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.7, opacity: 0 }}
                  whileTap={{ scale: 0.9 }}
                  transition={SPRING_BOUNCY}
                  onClick={() => useAudio.getState().cycleRate()}
                  aria-label="Change playback speed"
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none transition-colors",
                    mine
                      ? "bg-white/20 text-white hover:bg-white/30"
                      : "bg-accent-subtle text-accent-text hover:bg-accent/20",
                  )}
                >
                  {rate}×
                </motion.button>
              )}
            </AnimatePresence>
            {!voice && attachment.size && (
              <span className="truncate">{formatBytes(attachment.size)}</span>
            )}
          </span>
          {meta}
        </div>
      </div>
    </div>
  );
}
