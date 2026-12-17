"use client";

import { ImageOff, RotateCw } from "lucide-react";
import { useState } from "react";
import type { Attachment } from "@/shared/chat";
import { fileExtension } from "@/shared/files";
import { cn } from "@/lib/cn";
import { thumbnailUrl } from "../../api";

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
  const [loaded, setLoaded] = useState(false);
  const [useOriginal, setUseOriginal] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const { ratio, width } = mediaBoxSize(attachment.width, attachment.height);
  const ext = fileExtension(attachment.fileName);
  const directOnly = ext === "svg" || ext === "gif";
  const baseSrc = directOnly || useOriginal ? attachment.url : thumbnailUrl(attachment.url, 680);
  const src = retryKey > 0 ? `${baseSrc}${baseSrc.includes("?") ? "&" : "?"}r=${retryKey}` : baseSrc;

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        if (failed) {
          setFailed(false);
          setLoaded(false);
          setRetryKey((k) => k + 1);
          return;
        }
        onOpen();
      }}
      aria-label={failed ? `Retry loading ${attachment.fileName}` : `Open ${attachment.fileName}`}
      className={cn("group/image relative block overflow-hidden bg-raised", className)}
      style={{ width, maxWidth: "100%", aspectRatio: ratio }}
    >
      {/* Smooth LQIP blur placeholder underneath while thumbnail decodes */}
      {attachment.placeholder && !loaded && !failed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={attachment.placeholder}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-full scale-105 object-cover blur-md"
        />
      )}
      {!loaded && !attachment.placeholder && !failed && <span className="skeleton absolute inset-0" />}

      {failed ? (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-raised/90 px-3 text-center text-muted">
          <ImageOff className="size-5 opacity-75" aria-hidden="true" />
          <span className="inline-flex items-center gap-1 text-xs font-medium">
            <RotateCw className="size-3" aria-hidden="true" /> Tap to reload
          </span>
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={attachment.fileName}
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={() => {
            if (!directOnly && !useOriginal) {
              setUseOriginal(true);
            } else {
              setFailed(true);
            }
          }}
          className={cn(
            "absolute inset-0 size-full object-cover transition-[opacity,transform] duration-300 ease-out group-hover/image:scale-[1.015]",
            loaded ? "opacity-100" : "opacity-0",
          )}
        />
      )}
    </button>
  );
}
