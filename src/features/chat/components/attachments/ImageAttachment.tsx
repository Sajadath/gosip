"use client";

import { AnimatePresence, motion } from "motion/react";
import type { Attachment } from "@/shared/chat";
import { fileExtension, formatBytes } from "@/shared/files";
import { cn } from "@/lib/cn";
import { thumbnailUrl } from "../../api";
import { useMediaLoader } from "../../stores/mediaLoader";
import { MediaDownloadButton } from "./MediaDownloadButton";

const MAX_WIDTH = 340;
const MAX_HEIGHT = 420;
const MIN_WIDTH = 160;

export function mediaBoxSize(width?: number, height?: number, fallbackRatio = 4 / 3) {
  const ratio = width && height ? width / height : fallbackRatio;
  let boxWidth = MAX_WIDTH;
  if (boxWidth / ratio > MAX_HEIGHT) boxWidth = MAX_HEIGHT * ratio;
  return { ratio, width: Math.max(Math.round(boxWidth), MIN_WIDTH) };
}

export function ImageAttachment({
  attachment,
  onOpen,
  className,
}: {
  attachment: Attachment;
  onOpen: () => void;
  className?: string;
}) {
  const { ratio, width } = mediaBoxSize(attachment.width, attachment.height);
  const isLocalBlob = attachment.url.startsWith("blob:") || attachment.url.startsWith("data:");
  const ext = fileExtension(attachment.fileName);
  const directOnly = isLocalBlob || ext === "svg" || ext === "gif";
  const primarySrc = directOnly ? attachment.url : thumbnailUrl(attachment.url, 680);

  const entry = useMediaLoader((state) => state.entries[primarySrc]);
  const status = isLocalBlob ? "loaded" : (entry?.status ?? "idle");
  const resolvedSrc = isLocalBlob ? attachment.url : entry?.objectUrl ?? null;
  const loaded = status === "loaded" && !!resolvedSrc;
  const loading = status === "loading";

  const handleClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (loaded) {
      onOpen();
      return;
    }
    if (loading) {
      useMediaLoader.getState().cancel(primarySrc);
      return;
    }
    void useMediaLoader.getState().start(primarySrc, primarySrc, {
      expectedSize: attachment.size,
      fallbackUrl: attachment.url,
    });
  };

  const progressLabel = loading
    ? entry && entry.total > 0
      ? `${formatBytes(entry.loaded)} / ${formatBytes(entry.total)}`
      : entry && entry.loaded > 0
        ? formatBytes(entry.loaded)
        : "Loading…"
    : status === "error"
      ? "Tap to retry"
      : attachment.size
        ? formatBytes(attachment.size)
        : "Photo";

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={
        loaded
          ? `Open ${attachment.fileName}`
          : loading
            ? `Cancel loading ${attachment.fileName}`
            : `Load ${attachment.fileName}`
      }
      className={cn("group/media relative block overflow-hidden bg-raised", className)}
      style={{ width, maxWidth: "100%", aspectRatio: ratio }}
    >
      {/* Inline zero-network LQIP blur placeholder */}
      {attachment.placeholder ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={attachment.placeholder}
          alt=""
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 size-full scale-110 object-cover blur-lg transition-opacity duration-300",
            loaded ? "opacity-0" : "opacity-100",
          )}
        />
      ) : (
        !loaded && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-br from-slate-700/80 via-indigo-900/70 to-slate-900/90"
          />
        )
      )}

      {/* Loaded image from cached blob URL */}
      {loaded && resolvedSrc && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={resolvedSrc}
          alt={attachment.fileName}
          decoding="async"
          draggable={false}
          className="absolute inset-0 size-full object-cover animate-fade-in transition-transform duration-300 ease-out group-hover/media:scale-[1.015]"
        />
      )}

      {/* On-demand Telegram-style circular loader overlay */}
      <AnimatePresence>
        {!loaded && (
          <motion.span
            key="overlay"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="absolute inset-0 flex items-center justify-center bg-black/15"
          >
            <MediaDownloadButton
              status={status}
              progress={entry?.progress ?? null}
              size="lg"
              tone="overlay"
            />
            <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium tabular-nums text-white backdrop-blur-[4px]">
              {progressLabel}
            </span>
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}
