import { ArrowDownToLine } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Attachment } from "@/shared/chat";
import { fileExtension, formatBytes } from "@/shared/files";
import { downloadUrl } from "../../api";

function FoldedPageIcon({ mine, ext }: { mine?: boolean; ext: string }) {
  return (
    <span className="relative flex size-11 shrink-0 items-center justify-center">
      <svg viewBox="0 0 40 44" fill="none" aria-hidden="true" className="size-11">
        <path
          d="M6 4a4 4 0 0 1 4-4h16l10 10v30a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V4Z"
          className={mine ? "fill-white" : "fill-accent"}
        />
        <path
          d="M26 0v7a3 3 0 0 0 3 3h7L26 0Z"
          className={mine ? "fill-white/70" : "fill-white/35"}
        />
      </svg>
      <span
        className={cn(
          "absolute bottom-1.5 font-mono text-[9px] font-bold tracking-tight transition-opacity group-hover/file:opacity-0",
          mine ? "text-accent" : "text-white",
        )}
      >
        {ext}
      </span>
      <ArrowDownToLine
        aria-hidden="true"
        className={cn(
          "absolute bottom-1.5 size-4 opacity-0 transition-opacity group-hover/file:opacity-100",
          mine ? "text-accent" : "text-white",
        )}
      />
    </span>
  );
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
  return (
    <a
      href={downloadUrl(attachment.url, attachment.fileName)}
      download={attachment.fileName}
      onClick={(event) => event.stopPropagation()}
      className={cn(
        "group/file flex w-[min(19rem,68vw)] max-w-full items-center gap-3 rounded-xl px-2.5 py-2 pr-3 transition-colors duration-150",
        mine ? "hover:bg-white/10" : "hover:bg-raised/70",
      )}
    >
      <FoldedPageIcon mine={mine} ext={ext} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 break-all text-[14px] font-semibold leading-snug" dir="auto">
          {attachment.fileName}
        </span>
        <span className="mt-1 flex items-center justify-between gap-2">
          <span className={cn("text-xs tabular-nums leading-none", mine ? "text-white/80" : "text-subtle")}>
            {attachment.size ? formatBytes(attachment.size) : "Download"}
          </span>
          {meta}
        </span>
      </span>
    </a>
  );
}
