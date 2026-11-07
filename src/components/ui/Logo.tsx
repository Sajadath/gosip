import { cn } from "@/lib/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-flex size-9 items-center justify-center overflow-hidden rounded-[30%] bg-gradient-to-br from-white to-zinc-300 font-serif text-xl font-bold text-black shadow-[0_8px_24px_-8px_rgb(255_255_255/0.4)]",
        className,
      )}
    >
      G
      <span className="absolute -right-1 -top-1 size-3 rounded-full bg-accent shadow-[0_0_12px_var(--color-accent)]" />
    </span>
  );
}
