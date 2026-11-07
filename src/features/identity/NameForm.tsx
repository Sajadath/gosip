"use client";

import { ArrowRight } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { LIMITS } from "@/shared/chat";
import { nameSchema } from "@/shared/schemas";
import { useIdentity } from "./store";

export function NameForm({
  onDone,
  submitLabel = "Continue",
  autoFocus = true,
  className,
}: {
  onDone?: (name: string) => void;
  submitLabel?: string;
  autoFocus?: boolean;
  className?: string;
}) {
  const savedName = useIdentity((state) => state.name);
  const setName = useIdentity((state) => state.setName);
  const [value, setValue] = useState(savedName);
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = nameSchema.safeParse(value);
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Pick another name");
      return;
    }
    setName(result.data);
    onDone?.(result.data);
  };

  const preview = value.trim() || "?";

  return (
    <form onSubmit={submit} className={cn("w-full", className)} noValidate>
      <div
        className={cn(
          "flex items-center gap-2 rounded-2xl bg-white/[0.05] p-1.5 pl-2 ring-1 ring-inset ring-line-strong transition focus-within:bg-white/[0.07] focus-within:ring-accent/50",
          error && "ring-danger/60",
        )}
      >
        <Avatar name={preview} className="size-9 transition-all" />
        <input
          autoFocus={autoFocus}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          maxLength={LIMITS.maxNameLength}
          dir="auto"
          autoComplete="nickname"
          enterKeyHint="go"
          aria-label="Your name"
          aria-invalid={!!error}
          placeholder="What should we call you?"
          className="h-10 min-w-0 flex-1 bg-transparent px-1 text-[15px] outline-none placeholder:text-subtle"
        />
        <Button type="submit" variant="primary" className="h-10 rounded-xl px-4" disabled={!value.trim()}>
          <span className="hidden sm:inline">{submitLabel}</span>
          <ArrowRight className="size-4" />
        </Button>
      </div>
      <p className={cn("mt-2 h-4 px-2 text-left text-xs text-danger transition-opacity", !error && "opacity-0")}>
        {error}
      </p>
    </form>
  );
}
