"use client";

import { ArrowUp, Pause, Play, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import { IconButton } from "@/components/ui/IconButton";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";
import { LIMITS } from "@/shared/chat";
import { formatDuration } from "@/shared/files";
import type { RecorderState } from "../hooks/useVoiceRecorder";

const BARS = 40;

export function VoiceRecorderBar({
  state,
  elapsed,
  levels,
  onCancel,
  onTogglePause,
  onSend,
}: {
  state: RecorderState;
  elapsed: number;
  levels: number[];
  onCancel: () => void;
  onTogglePause: () => void;
  onSend: () => void;
}) {
  const paused = state === "paused";
  const requesting = state === "requesting";
  const padded = [...Array.from({ length: Math.max(0, BARS - levels.length) }, () => 0), ...levels];
  const nearLimit = elapsed > LIMITS.maxVoiceSeconds - 30;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      transition={{ duration: 0.18 }}
      className="flex items-center gap-1 p-1.5"
      role="group"
      aria-label="Recording a voice message"
    >
      <IconButton label="Discard recording" onClick={onCancel} className="text-danger hover:bg-danger/10 hover:text-danger">
        <Trash2 />
      </IconButton>

      <div className="flex min-w-0 flex-1 items-center gap-3 px-1.5">
        <span className="flex shrink-0 items-center gap-2 text-sm font-medium tabular-nums">
          <span
            className={cn(
              "size-2.5 rounded-full bg-danger",
              !paused && !requesting && "animate-pulse shadow-[0_0_12px_var(--color-danger)]",
              paused && "bg-subtle",
            )}
          />
          <span className={cn(nearLimit && "text-danger")}>{requesting ? "0:00" : formatDuration(elapsed)}</span>
        </span>

        <div className="flex h-8 min-w-0 flex-1 items-center justify-end gap-[2px] overflow-hidden" aria-hidden>
          {requesting ? (
            <span className="flex items-center gap-2 text-xs text-muted">
              <Spinner className="size-3.5" /> Waiting for microphone…
            </span>
          ) : (
            padded.map((level, index) => (
              <span
                key={index}
                className={cn(
                  "w-[3px] shrink-0 rounded-full transition-[height] duration-75",
                  paused ? "bg-white/20" : "bg-accent",
                )}
                style={{ height: `${Math.max(10, Math.round(level * 100))}%`, opacity: 0.35 + (index / BARS) * 0.65 }}
              />
            ))
          )}
        </div>
      </div>

      <IconButton label={paused ? "Resume recording" : "Pause recording"} onClick={onTogglePause} disabled={requesting}>
        {paused ? <Play className="fill-current" /> : <Pause className="fill-current" />}
      </IconButton>

      <motion.button
        type="button"
        onClick={onSend}
        disabled={requesting}
        aria-label="Send voice message"
        whileTap={{ scale: 0.9 }}
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink shadow-[0_6px_20px_-6px_var(--color-accent)] disabled:opacity-50"
      >
        <ArrowUp className="size-5" strokeWidth={2.5} />
      </motion.button>
    </motion.div>
  );
}
