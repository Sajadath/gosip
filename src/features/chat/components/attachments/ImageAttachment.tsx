"use client";

import Image from "next/image";
import { useState } from "react";
import type { Attachment } from "@/shared/chat";
import { fileExtension } from "@/shared/files";
import { cn } from "@/lib/cn";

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
  const { ratio, width } = mediaBoxSize(attachment.width, attachment.height);
  const ext = fileExtension(attachment.fileName);
  const unoptimized = ext === "svg" || ext === "gif";

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
      aria-label={`Open ${attachment.fileName}`}
      className={cn("group/image relative block overflow-hidden bg-white/[0.04]", className)}
      style={{ width, maxWidth: "100%", aspectRatio: ratio }}
    >
      {!loaded && !attachment.placeholder && <span className="skeleton absolute inset-0" />}
      <Image
        src={attachment.url}
        alt={attachment.fileName}
        fill
        sizes="(max-width: 640px) 80vw, 340px"
        unoptimized={unoptimized}
        placeholder={attachment.placeholder ? "blur" : "empty"}
        blurDataURL={attachment.placeholder}
        onLoad={() => setLoaded(true)}
        draggable={false}
        className={cn(
          "object-cover transition-[opacity,transform,filter] duration-500 ease-out group-hover/image:scale-[1.03]",
          loaded ? "opacity-100 blur-0" : "opacity-0 blur-sm",
          attachment.placeholder && "opacity-100",
        )}
      />
    </button>
  );
}
