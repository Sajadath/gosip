"use client";

import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Attachment } from "@/shared/chat";
import { fileExtension, formatBytes } from "@/shared/files";
import { downloadUrl } from "../../api";
import { useMediaLoader } from "../../stores/mediaLoader";
import { MediaDownloadButton } from "./MediaDownloadButton";

function triggerBlobDownload(objectUrl: string, fileName: string) {
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function FileAttachment({
  attachment,
  mine,
  meta,
}: {
  attachment: Attachment;
  mine?: boolean;
  meta?: ReactNode;
}) {
  const ext = fileExtension(attachment.fileName).slice(0, 4).toUpperCase() || "FILE";
  const dlUrl = downloadUrl(attachment.url, attachment.fileName);
  const entry = useMediaLoader((state) => state.entries[dlUrl]);
  const status = entry?.status ?? "idle";
  const loading = status === "loading";
  const loaded = status === "loaded" && !!entry?.objectUrl;

  const handleClick = async (event: React.MouseEvent) => {
    event.stopPropagation();
    if (loaded && entry?.objectUrl) {
      triggerBlobDownload(entry.objectUrl, attachment.fileName);
      return;
    }
    if (loading) {
      useMediaLoader.getState().cancel(dlUrl);
      return;
    }
    const objectUrl = await useMediaLoader.getState().start(dlUrl, dlUrl, {
      expectedSize: attachment.size,
    });
    if (objectUrl) {
      triggerBlobDownload(objectUrl, attachment.fileName);
    }
  };

  const subtitle = loading
    ? entry && entry.total > 0
      ? `${formatBytes(entry.loaded)} / ${formatBytes(entry.total)}`
      : entry && entry.loaded > 0
        ? formatBytes(entry.loaded)
        : "Downloading…"
    : status === "error"
      ? "Download failed · Tap to retry"
      : `${ext}${attachment.size ? ` · ${formatBytes(attachment.size)}` : ""}`;

  return (
    <button
      type="button"
      onClick={(event) => void handleClick(event)}
      aria-label={
        loading
          ? `Cancel downloading ${attachment.fileName}`
          : loaded
            ? `Save ${attachment.fileName}`
            : `Download ${attachment.fileName}`
      }
      className={cn(
        "group/file flex w-[min(19rem,68vw)] max-w-full items-center gap-3 rounded-xl px-2.5 py-2 pr-3 text-left transition-colors duration-150",
        mine ? "hover:bg-white/10" : "hover:bg-raised/70",
      )}
    >
      {loaded ? (
        <span
          className={cn(
            "flex size-[42px] shrink-0 items-center justify-center rounded-full",
            mine ? "bg-white text-accent" : "bg-accent text-accent-ink",
          )}
        >
          <Check className="size-5" aria-hidden="true" />
        </span>
      ) : (
        <MediaDownloadButton
          status={status}
          progress={entry?.progress ?? null}
          size="sm"
          tone={mine ? "mine" : "accent"}
        />
      )}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 break-all text-[14px] font-semibold leading-snug" dir="auto">
          {attachment.fileName}
        </span>
        <span className="mt-1 flex items-center justify-between gap-2">
          <span className={cn("truncate text-xs tabular-nums leading-none", mine ? "text-white/80" : "text-subtle")}>
            {subtitle}
          </span>
          {meta}
        </span>
      </span>
    </button>
  );
}
