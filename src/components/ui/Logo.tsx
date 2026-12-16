import { cn } from "@/lib/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink shadow-sm",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" fill="none" className="size-[19px] -translate-x-[0.5px]">
        <path
          d="M20.4 4.7 3.6 11.2c-.8.3-.78 1.44.03 1.71l4.3 1.43 1.65 4.83c.26.75 1.24.94 1.76.33l2.33-2.72 4.1 3.04c.64.47 1.56.13 1.74-.65l2.35-13.28c.17-.95-.78-1.69-1.46-1.19Z"
          fill="currentColor"
        />
        <path
          d="m9.4 13.8 7.5-5.7"
          stroke="var(--accent)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
