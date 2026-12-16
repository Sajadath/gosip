"use client";

import { Mic, RotateCw, Trash2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useShallow } from "zustand/react/shallow";
import { IconButton } from "@/components/ui/IconButton";
import { ProgressRing } from "@/components/ui/Spinner";
import { SPRING_SNAPPY } from "@/lib/motion";
import type { Room } from "@/shared/chat";
import { fileExtension, fileKind, formatBytes, formatDuration } from "@/shared/files";
import { cn } from "@/lib/cn";
import { useUploads, type UploadItem } from "../stores/uploads";

function formatEta(remainingBytes: number, speedBps: number): string | null {
  if (speedBps <= 0 || remainingBytes <= 0) return null;
  const seconds = Math.ceil(remainingBytes / speedBps);
  if (seconds < 60) return `${seconds}s left`;
  const mins = Math.ceil(seconds / 60);
  return `${mins}m left`;
}

function UploadBubble({ item }: { item: UploadItem }) {
  const { cancel, retry, remove } = useUploads.getState();
  const failed = item.status === "failed";
  const kind = fileKind(item.file.name, item.file.type);
  const percent = Math.round(item.progress * 100);
  const loaded = item.loadedBytes || Math.round(item.file.size * item.progress);
  const total = item.totalBytes || item.file.size;
  const eta = item.status === "uploading" ? formatEta(total - loaded, item.speedBps) : null;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.14 } }}
      transition={SPRING_SNAPPY}
      className="mx-auto flex w-full max-w-[740px] justify-end px-3 pt-1.5 sm:px-5"
    >
      <div
        className={cn(
          "tg-bubble-shadow flex w-[min(21rem,82vw)] max-w-full flex-col overflow-hidden rounded-[18px] rounded-br-[4px] p-1.5",
          failed
            ? "border border-danger/40 bg-surface text-ink"
            : "bg-bubble-mine text-bubble-mine-ink",
        )}
      >
        <div className="flex items-center gap-3 p-1 pr-2">
          <div
            className={cn(
              "relative size-12 shrink-0 overflow-hidden rounded-xl",
              failed ? "bg-danger-subtle text-danger" : "bg-black/20",
            )}
          >
            {item.voice ? (
              <span className="flex size-full items-center justify-center text-current">
                <Mic className="size-4" aria-hidden="true" />
              </span>
            ) : kind === "image" && item.previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.previewUrl} alt="" className="size-full object-cover opacity-75" />
            ) : (
              <span className="flex size-full items-center justify-center font-mono text-[10px] font-semibold tracking-wider text-current">
                {fileExtension(item.file.name).slice(0, 4).toUpperCase() || "FILE"}
              </span>
            )}
            {!failed && (
              <button
                type="button"
                onClick={() => cancel(item.id)}
                aria-label={`Cancel upload of ${item.file.name}`}
                className="group/cancel absolute inset-0 flex items-center justify-center bg-black/35 text-white"
              >
                <ProgressRing
                  value={item.status === "queued" ? 0.03 : Math.max(0.03, item.progress)}
                  className="absolute size-10 text-white"
                />
                <X className="size-3.5 transition-transform group-hover/cancel:scale-110" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <p className="truncate text-sm font-medium" dir="auto" title={item.file.name}>
                {item.voice ? `Voice message · ${formatDuration(item.voice.duration)}` : item.file.name}
              </p>
              {!failed && (
                <span className="shrink-0 text-[11px] font-semibold tabular-nums text-white/90">
                  {percent}%
                </span>
              )}
            </div>

            <p className={cn("mt-0.5 truncate text-[11.5px] tabular-nums", failed ? "text-danger" : "text-white/80")}>
              {failed
                ? item.error || "Upload failed"
                : item.status === "queued"
                  ? `Queued · ${formatBytes(total)}`
                  : `${formatBytes(loaded)} / ${formatBytes(total)}${item.speedBps > 0 ? ` · ${formatBytes(item.speedBps)}/s` : ""}${eta ? ` · ${eta}` : ""}`}
            </p>

            {!failed && (
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-white transition-[width] duration-150 ease-out"
                  style={{ width: `${Math.max(4, percent)}%` }}
                />
              </div>
            )}
          </div>

          {failed && (
            <div className="flex shrink-0 gap-0.5">
              <IconButton label="Retry upload" size="icon-sm" onClick={() => retry(item.id)}>
                <RotateCw aria-hidden="true" />
              </IconButton>
              <IconButton label="Discard" size="icon-sm" onClick={() => remove(item.id)}>
                <Trash2 aria-hidden="true" />
              </IconButton>
            </div>
          )}
        </div>
        {item.caption && (
          <p className="px-2 pb-1 text-[15px]" dir="auto">
            {item.caption}
          </p>
        )}
      </div>
    </motion.div>
  );
}

export function PendingUploads({ room }: { room: Room }) {
  const items = useUploads(useShallow((state) => state.items.filter((item) => item.room === room)));
  return (
    <AnimatePresence initial={false}>
      {items.map((item) => (
        <UploadBubble key={item.id} item={item} />
      ))}
    </AnimatePresence>
  );
}
