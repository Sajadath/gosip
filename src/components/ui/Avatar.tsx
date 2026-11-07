import { avatarGradient, initials } from "@/lib/format";
import { cn } from "@/lib/cn";

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-8 shrink-0 select-none items-center justify-center rounded-full bg-gradient-to-br text-[11px] font-bold tracking-wide text-white/95 shadow-inner ring-1 ring-white/10",
        avatarGradient(name),
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
