import { MessageCircleDashed, RotateCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

export function ListSkeleton() {
  const rows = [
    { mine: false, w: "w-48", h: "h-10" },
    { mine: false, w: "w-68", h: "h-14" },
    { mine: true, w: "w-40", h: "h-10" },
    { mine: false, w: "w-56", h: "h-36" },
    { mine: true, w: "w-60", h: "h-12" },
    { mine: true, w: "w-32", h: "h-10" },
  ];
  return (
    <div
      className="mx-auto flex h-full w-full max-w-[740px] flex-col justify-end gap-2.5 px-4 pb-28"
      aria-busy="true"
      aria-label="Loading messages"
    >
      {rows.map((row, index) => (
        <div key={index} className={cn("flex items-end gap-2.5", row.mine && "flex-row-reverse")}>
          {!row.mine && <span className="skeleton size-8 rounded-full" />}
          <span className={cn("skeleton max-w-[75%] rounded-[18px]", row.w, row.h)} />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, isDraft }: { title: string; isDraft?: boolean }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 text-center">
      <div className="tg-glass max-w-xs rounded-[22px] px-6 py-7">
        <span className="mx-auto mb-3.5 flex size-12 items-center justify-center rounded-full bg-accent-subtle text-accent-text">
          <MessageCircleDashed className="size-6" aria-hidden="true" />
        </span>
        <h2 className="text-base font-semibold tracking-tight text-ink">
          {isDraft ? `Say hi to ${title}` : `No messages in ${title} yet`}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          {isDraft
            ? "This direct chat will only be created once you send your first message or file."
            : "Send a message, record a voice note, or drop any file up to 500 MB to start chatting."}
        </p>
      </div>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 text-center">
      <div className="tg-glass max-w-xs rounded-[22px] px-6 py-7">
        <span className="mx-auto mb-3.5 flex size-12 items-center justify-center rounded-full bg-danger-subtle text-danger">
          <WifiOff className="size-5" aria-hidden="true" />
        </span>
        <h2 className="text-base font-semibold text-ink">Couldn&apos;t load messages</h2>
        <p className="mt-1 text-sm text-muted">{message}</p>
        <Button variant="primary" size="sm" className="mt-4" onClick={onRetry}>
          <RotateCw className="size-3.5" aria-hidden="true" /> Try again
        </Button>
      </div>
    </div>
  );
}
