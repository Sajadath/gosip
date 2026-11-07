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
        "mx-1.5 mt-1.5 flex min-w-0 max-w-[calc(100%-0.75rem)] items-center gap-2.5 overflow-hidden rounded-xl border-l-[3px] py-1.5 pl-2.5 pr-3 text-left transition-colors",
        mine ? "border-accent bg-accent/10 hover:bg-accent/15" : "border-accent/70 bg-white/[0.05] hover:bg-white/[0.08]",
      )}
    >
      {attachment?.kind === "image" ? (
        <Image
          src={attachment.url}
          alt=""
          width={36}
          height={36}
          className="size-9 shrink-0 rounded-md object-cover"
        />
      ) : attachment ? (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-white/[0.06]">
          <KindIcon kind={attachment.kind} className="size-4 text-accent" />
        </span>
      ) : null}
      <span className="min-w-0">
        <span className="block truncate text-xs font-semibold text-accent">{reply.name}</span>
        <span className="block truncate text-[13px] text-muted" dir="auto">
          {reply.text || (attachment ? attachment.fileName || KIND_LABEL[attachment.kind] : "Message")}
        </span>
      </span>
    </button>
  );
}
