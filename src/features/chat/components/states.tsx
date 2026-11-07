import { MessageCircleDashed, RotateCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

export function ListSkeleton() {
  const rows = [
    { mine: false, w: "w-52", h: "h-11" },
    { mine: false, w: "w-72", h: "h-16" },
    { mine: true, w: "w-44", h: "h-11" },
    { mine: false, w: "w-60", h: "h-40" },
    { mine: true, w: "w-64", h: "h-14" },
    { mine: true, w: "w-36", h: "h-11" },
  ];
  return (
    <div className="mx-auto flex h-full w-full max-w-3xl flex-col justify-end gap-3 px-4 pb-32" aria-busy aria-label="Loading messages">
      {rows.map((row, index) => (
        <div key={index} className={cn("flex items-end gap-2", row.mine && "flex-row-reverse")}>
          {!row.mine && <span className="skeleton size-8 rounded-full" />}
          <span className={cn("skeleton max-w-[75%] rounded-[22px]", row.w, row.h)} />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title }: { title: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 text-center">
      <div className="relative mb-5">
        <span className="absolute inset-0 rounded-full bg-accent/30 blur-2xl" />
        <span className="relative flex size-16 items-center justify-center rounded-3xl bg-elevated ring-1 ring-line-strong">
          <MessageCircleDashed className="size-7 text-accent" />
        </span>
      </div>
      <h2 className="text-lg font-semibold tracking-tight">It&apos;s quiet in {title}</h2>
      <p className="mt-1.5 max-w-xs text-sm text-muted">
        Say hi, or drop a photo, voice note, video or any file up to 500 MB.
      </p>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 text-center">
      <span className="mb-4 flex size-14 items-center justify-center rounded-3xl bg-danger/10 ring-1 ring-danger/30">
        <WifiOff className="size-6 text-danger" />
      </span>
      <h2 className="text-lg font-semibold">Couldn&apos;t load messages</h2>
      <p className="mt-1 max-w-xs text-sm text-muted">{message}</p>
      <Button className="mt-5" onClick={onRetry}>
        <RotateCw className="size-4" /> Try again
      </Button>
    </div>
  );
}
