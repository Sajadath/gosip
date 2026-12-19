"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { Attachment } from "@/shared/chat";
import { formatBytes, formatDuration } from "@/shared/files";
import { cn } from "@/lib/cn";
import { useAudio } from "../../stores/audio";
import { useMediaLoader } from "../../stores/mediaLoader";
import { mediaBoxSize } from "./ImageAttachment";
import { MediaDownloadButton } from "./MediaDownloadButton";

export function VideoAttachment({ attachment, className }: { attachment: Attachment; className?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    attachment.width && attachment.height ? { width: attachment.width, height: attachment.height } : null,
  );
  const [duration, setDuration] = useState(attachment.duration ?? 0);
  const [autoPlayReady, setAutoPlayReady] = useState(false);

  const isLocalBlob = attachment.url.startsWith("blob:") || attachment.url.startsWith("data:");
  const mediaKey = attachment.url;
  const entry = useMediaLoader((state) => state.entries[mediaKey]);
  const status = isLocalBlob ? "loaded" : (entry?.status ?? "idle");
  const resolvedSrc = isLocalBlob ? attachment.url : entry?.objectUrl ?? null;
  const loaded = status === "loaded" && !!resolvedSrc;
  const loading = status === "loading";

  const box = mediaBoxSize(size?.width, size?.height, 16 / 9);

  useEffect(() => {
    if (loaded && autoPlayReady && videoRef.current) {
      useAudio.getState().pause();
      void videoRef.current.play().catch(() => undefined);
    }
  }, [loaded, autoPlayReady]);

  const handleAction = () => {
    if (loading) {
      useMediaLoader.getState().cancel(mediaKey);
      return;
    }
    setAutoPlayReady(true);
    void useMediaLoader.getState().start(mediaKey, attachment.url, {
      expectedSize: attachment.size,
    });
  };

  const badgeText = loading
    ? entry && entry.total > 0
      ? `${formatBytes(entry.loaded)} / ${formatBytes(entry.total)}`
      : entry && entry.loaded > 0
        ? formatBytes(entry.loaded)
        : "Loading video…"
    : status === "error"
      ? "Tap to retry"
      : `${duration ? formatDuration(duration) : "Video"}${attachment.size ? ` · ${formatBytes(attachment.size)}` : ""}`;

  return (
    <div
      className={cn("relative overflow-hidden bg-black", className)}
      style={{ width: box.width, maxWidth: "100%", aspectRatio: box.ratio }}
      onClick={(event) => event.stopPropagation()}
    >
      {/* Only mount <video> after user clicks to load (zero eager network requests) */}
      {loaded && resolvedSrc ? (
        <video
          ref={videoRef}
          src={resolvedSrc}
          width={box.width}
          height={Math.round(box.width / box.ratio)}
          playsInline
          controls
          onLoadedMetadata={(event) => {
            const video = event.currentTarget;
            if (video.videoWidth && video.videoHeight) {
              setSize({ width: video.videoWidth, height: video.videoHeight });
            }
            if (Number.isFinite(video.duration)) setDuration(video.duration);
          }}
          onPlay={() => {
            useAudio.getState().pause();
          }}
          className="size-full animate-fade-in object-contain"
        />
      ) : (
        <>
          {attachment.placeholder ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={attachment.placeholder}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 size-full scale-110 object-cover blur-lg"
            />
          ) : (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-slate-800 via-zinc-900 to-black"
            />
          )}

          <AnimatePresence>
            <motion.button
              type="button"
              onClick={handleAction}
              initial={{ opacity: 0.9 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              aria-label={loading ? `Cancel loading ${attachment.fileName}` : `Load video ${attachment.fileName}`}
              className="group/media absolute inset-0 flex items-center justify-center bg-gradient-to-t from-black/55 via-black/15 to-black/20"
            >
              <MediaDownloadButton
                status={status}
                progress={entry?.progress ?? null}
                size="lg"
                tone="overlay"
              />
              <span className="absolute bottom-2 left-2 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-white backdrop-blur-[4px]">
                {badgeText}
              </span>
            </motion.button>
          </AnimatePresence>
        </>
      )}
    </div>
  );
}
