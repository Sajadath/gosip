"use client";

import { Pause, Play, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import { IconButton } from "@/components/ui/IconButton";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";
import { LIMITS } from "@/shared/chat";
import { formatDuration } from "@/shared/files";
import type { RecorderState } from "../hooks/useVoiceRecorder";

const BARS = 36;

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
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 4 }}
      transition={{ duration: 0.14 }}
      className="flex items-center gap-1 p-1.5"
      role="group"
      aria-label="Recording a voice message"
    >
      <IconButton
        label="Discard recording"
        onClick={onCancel}
        className="text-danger hover:bg-danger-subtle hover:text-danger"
      >
        <Trash2 aria-hidden="true" />
      </IconButton>

      <div className="flex min-w-0 flex-1 items-center gap-3 px-1">
        <span className="flex shrink-0 items-center gap-2 text-sm font-medium tabular-nums text-ink">
          <span
            aria-hidden="true"
            className={cn("size-2 rounded-full", paused ? "bg-subtle" : "animate-pulse bg-danger")}
          />
          <span className={cn(nearLimit && "text-danger")}>{requesting ? "0:00" : formatDuration(elapsed)}</span>
        </span>

        <div className="flex h-7 min-w-0 flex-1 items-center justify-end gap-[2px] overflow-hidden" aria-hidden="true">
          {requesting ? (
            <span className="flex items-center gap-2 text-xs text-muted">
              <Spinner className="size-3.5" /> Waiting for microphone…
            </span>
          ) : (
            padded.map((level, index) => (
              <span
                key={index}
                className={cn(
                  "min-w-0 flex-1 rounded-full transition-[height] duration-75",
                  paused ? "bg-line-strong" : "bg-accent",
                )}
                style={{ height: `${Math.max(14, Math.round(level * 100))}%`, opacity: 0.35 + (index / BARS) * 0.65 }}
              />
            ))
          )}
        </div>
      </div>

      <IconButton label={paused ? "Resume recording" : "Pause recording"} onClick={onTogglePause} disabled={requesting}>
        {paused ? <Play className="fill-current" aria-hidden="true" /> : <Pause className="fill-current" aria-hidden="true" />}
      </IconButton>

      <motion.button
        type="button"
        onClick={onSend}
        disabled={requesting}
        aria-label="Send voice message"
        whileTap={{ scale: 0.92 }}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
      >
        <PaperPlaneIcon className="size-[18px] -translate-x-[0.5px]" />
      </motion.button>
    </motion.div>
  );
}
