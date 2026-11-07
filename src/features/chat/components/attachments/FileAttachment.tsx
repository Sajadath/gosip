import { ArrowDownToLine } from "lucide-react";
import type { Attachment } from "@/shared/chat";
import { fileExtension, formatBytes } from "@/shared/files";
import { downloadUrl } from "../../api";

export function FileAttachment({ attachment }: { attachment: Attachment }) {
  const ext = fileExtension(attachment.fileName).slice(0, 4).toUpperCase() || "FILE";
  return (
    <a
      href={downloadUrl(attachment.url, attachment.fileName)}
      download={attachment.fileName}
      onClick={(event) => event.stopPropagation()}
      className="group/file flex w-[min(19rem,70vw)] items-center gap-3 rounded-2xl p-2 pr-3 transition-colors hover:bg-white/[0.04]"
    >
      <span className="relative flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-accent/25 to-accent/5 text-[10px] font-bold tracking-wider text-accent ring-1 ring-inset ring-accent/25">
        {ext}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 break-all text-sm font-medium leading-snug" dir="auto">
          {attachment.fileName}
        </span>
        <span className="mt-0.5 block text-xs text-muted">
          {attachment.size ? formatBytes(attachment.size) : "Download"}
        </span>
      </span>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-muted transition group-hover/file:bg-accent group-hover/file:text-accent-ink">
        <ArrowDownToLine className="size-4" />
      </span>
    </a>
  );
}
