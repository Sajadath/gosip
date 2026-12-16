"use client";

import Image from "next/image";
import type { ReplyPreview } from "@/shared/chat";
import { cn } from "@/lib/cn";
import { KIND_LABEL, KindIcon } from "./attachments/kind";

export function ReplyQuote({
  reply,
  mine,
  onJump,
}: {
  reply: ReplyPreview;
  mine: boolean;
  onJump: (id: string) => void;
}) {
  const attachment = reply.attachment;
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onJump(reply.id);
      }}
      className={cn(
        "mx-2 mt-2 flex min-w-0 max-w-[calc(100%-1rem)] items-stretch gap-2 overflow-hidden rounded-[10px] py-1.5 pl-2 pr-2.5 text-left transition-colors duration-100",
        mine ? "bg-black/15 hover:bg-black/22" : "bg-accent-subtle hover:bg-accent/18",
      )}
    >
      <span
        aria-hidden="true"
        className={cn("w-[2.5px] shrink-0 rounded-full", mine ? "bg-white/85" : "bg-accent")}
      />
      {attachment?.kind === "image" ? (
        <Image
          src={attachment.url}
          alt=""
          width={32}
          height={32}
          className="size-8 shrink-0 self-center rounded-md object-cover"
        />
      ) : attachment ? (
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center self-center rounded-md",
            mine ? "bg-white/15 text-white" : "bg-surface text-accent-text",
          )}
        >
          <KindIcon kind={attachment.kind} className="size-4" />
        </span>
      ) : null}
      <span className="min-w-0 self-center">
        <span className={cn("block truncate text-xs font-semibold", mine ? "text-white" : "text-accent-text")}>
          {reply.name}
        </span>
        <span className={cn("block truncate text-xs", mine ? "text-white/80" : "text-muted")} dir="auto">
          {reply.text || (attachment ? attachment.fileName || KIND_LABEL[attachment.kind] : "Message")}
        </span>
      </span>
    </button>
  );
}
