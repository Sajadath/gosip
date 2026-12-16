"use client";

import { Play } from "lucide-react";
import { useRef, useState } from "react";
import type { Attachment } from "@/shared/chat";
import { formatBytes, formatDuration } from "@/shared/files";
import { cn } from "@/lib/cn";
import { useAudio } from "../../stores/audio";
import { mediaBoxSize } from "./ImageAttachment";

export function VideoAttachment({ attachment, className }: { attachment: Attachment; className?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [duration, setDuration] = useState(attachment.duration ?? 0);
  const box = mediaBoxSize(size?.width, size?.height, 16 / 9);

  const start = () => {
    setStarted(true);
    void videoRef.current?.play();
  };

  return (
    <div
      className={cn("relative overflow-hidden bg-black", className)}
      style={{ width: box.width, maxWidth: "100%", aspectRatio: box.ratio }}
      onClick={(event) => event.stopPropagation()}
    >
      <video
        ref={videoRef}
        src={`${attachment.url}#t=0.1`}
        preload="metadata"
        playsInline
        controls={started}
        onLoadedMetadata={(event) => {
          const video = event.currentTarget;
          if (video.videoWidth && video.videoHeight) setSize({ width: video.videoWidth, height: video.videoHeight });
          if (Number.isFinite(video.duration)) setDuration(video.duration);
        }}
        onPlay={() => {
          setStarted(true);
          useAudio.getState().pause();
        }}
        className="size-full object-contain"
      />
      {!started && (
        <button
          type="button"
          onClick={start}
          aria-label={`Play ${attachment.fileName}`}
          className="group/video absolute inset-0 flex items-center justify-center bg-gradient-to-t from-black/55 via-transparent to-black/15"
        >
          <span className="flex size-12 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white transition-[background-color,transform] duration-150 group-hover/video:scale-105 group-hover/video:bg-black/75">
            <Play className="ml-0.5 size-5 fill-white text-white" aria-hidden="true" />
          </span>
          <span className="absolute bottom-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-medium tabular-nums text-white">
            {duration ? formatDuration(duration) : "Video"}
            {attachment.size ? ` · ${formatBytes(attachment.size)}` : ""}
          </span>
        </button>
      )}
    </div>
  );
}
