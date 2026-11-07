import type { ButtonHTMLAttributes, Ref } from "react";
import { cn } from "@/lib/cn";

const variants = {
  primary:
    "bg-accent text-accent-ink font-semibold shadow-[0_8px_24px_-8px_var(--color-accent)] hover:bg-accent-soft active:brightness-95",
  secondary: "bg-white/[0.06] text-ink ring-1 ring-inset ring-line-strong hover:bg-white/[0.1]",
  ghost: "text-muted hover:text-ink hover:bg-white/[0.06]",
  danger: "bg-danger text-white font-semibold hover:brightness-110 shadow-[0_8px_24px_-10px_var(--color-danger)]",
} as const;

const sizes = {
  sm: "h-8 px-3 text-xs rounded-xl gap-1.5",
  md: "h-10 px-4 text-sm rounded-2xl gap-2",
  lg: "h-12 px-6 text-[15px] rounded-2xl gap-2.5",
  icon: "size-10 rounded-full [&_svg]:size-5",
  "icon-sm": "size-8 rounded-full [&_svg]:size-4",
} as const;

export type ButtonVariant = keyof typeof variants;
export type ButtonSize = keyof typeof sizes;

export function buttonClass({
  variant = "secondary",
  size = "md",
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  return cn(
    "inline-flex shrink-0 select-none items-center justify-center font-medium whitespace-nowrap transition-[background-color,color,box-shadow,transform,opacity] duration-200 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-40 [&_svg]:shrink-0",
    variants[variant],
    sizes[size],
    className,
  );
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  ref?: Ref<HTMLButtonElement>;
};

export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClass({ variant, size, className })} {...props} />;
}
