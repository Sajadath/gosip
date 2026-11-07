"use client";

import { Mic, RotateCw, Trash2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useShallow } from "zustand/react/shallow";
import { IconButton } from "@/components/ui/IconButton";
import { ProgressRing } from "@/components/ui/Spinner";
import type { Room } from "@/shared/chat";
import { fileExtension, fileKind, formatBytes, formatDuration } from "@/shared/files";
import { cn } from "@/lib/cn";
import { useUploads, type UploadItem } from "../stores/uploads";

function UploadBubble({ item }: { item: UploadItem }) {
  const { cancel, retry, remove } = useUploads.getState();
  const failed = item.status === "failed";
  const kind = fileKind(item.file.name, item.file.type);
  const percent = Math.round(item.progress * 100);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }}
      className="mx-auto flex w-full max-w-3xl justify-end px-2 pt-1.5 sm:px-4"
    >
      <div
        className={cn(
          "flex max-w-[min(82%,34rem)] flex-col overflow-hidden rounded-[22px] rounded-br-md bg-gradient-to-br from-accent/[0.16] to-accent/[0.08] p-1 ring-1 ring-inset ring-accent/20",
          failed && "from-danger/15 to-danger/5 ring-danger/30",
        )}
      >
        <div className="flex items-center gap-3 p-1.5 pr-2">
          <div className="relative size-14 shrink-0 overflow-hidden rounded-2xl bg-black/30">
            {item.voice ? (
              <span className="flex size-full items-center justify-center bg-accent/15 text-accent">
                <Mic className="size-5" />
              </span>
            ) : kind === "image" && item.previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.previewUrl} alt="" className="size-full object-cover opacity-70" />
            ) : (
              <span className="flex size-full items-center justify-center text-[10px] font-bold tracking-wider text-accent">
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
                <ProgressRing value={item.status === "queued" ? 0.02 : item.progress} className="absolute size-11 text-white" />
                <X className="size-4 transition group-hover/cancel:scale-110" />
              </button>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium" dir="auto" title={item.file.name}>
              {item.voice ? `Voice message · ${formatDuration(item.voice.duration)}` : item.file.name}
            </p>
            <p className={cn("mt-0.5 text-xs tabular-nums text-muted", failed && "text-danger")}>
              {failed
                ? item.error || "Upload failed"
                : item.status === "queued"
                  ? `Waiting · ${formatBytes(item.file.size)}`
                  : `${formatBytes(item.file.size * item.progress)} of ${formatBytes(item.file.size)} · ${percent}%`}
            </p>
          </div>
          {failed && (
            <div className="flex shrink-0 gap-0.5">
              <IconButton label="Retry upload" size="icon-sm" onClick={() => retry(item.id)}>
                <RotateCw />
              </IconButton>
              <IconButton label="Discard" size="icon-sm" onClick={() => remove(item.id)}>
                <Trash2 />
              </IconButton>
            </div>
          )}
        </div>
        {item.caption && (
          <p className="px-2.5 pb-1.5 text-[15px]" dir="auto">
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
