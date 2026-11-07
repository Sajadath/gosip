"use client";

import { ArrowRight, KeyRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { sileo } from "sileo";
import { Spinner } from "@/components/ui/Spinner";
import { ApiError, roomsApi } from "@/features/chat/api";
import { cn } from "@/lib/cn";
import { normalizeRoomCode } from "@/shared/chat";
import { useRecentRooms } from "./store";

/** Groups what's typed as xxxx-xxxx-xxxx; pasted invite links are accepted as-is. */
function formatCodeInput(raw: string) {
  if (raw.includes("/")) return raw;
  const compact = raw.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12);
  return compact.match(/.{1,4}/g)?.join("-") ?? "";
}

export function JoinRoomForm({ className }: { className?: string }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const code = normalizeRoomCode(value);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!code) {
      sileo.warning({ title: "Check the code", description: "Room codes look like k7mq-2xpa-9tfz." });
      return;
    }
    setPending(true);
    try {
      const { room } = await roomsApi.get(code);
      useRecentRooms.getState().remember(room);
      router.push(room.href);
    } catch (error) {
      sileo.error({
        title: error instanceof ApiError && error.status === 404 ? "Room not found" : "Couldn't join",
        description:
          error instanceof ApiError && error.status === 404
            ? "No room uses that code. Double-check it with whoever shared it."
            : (error as Error).message,
      });
      setPending(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      className={cn(
        "flex items-center gap-2 rounded-2xl bg-white/[0.04] p-1.5 pl-3.5 ring-1 ring-inset ring-line transition focus-within:ring-accent/40",
        className,
      )}
    >
      <KeyRound className="size-4 shrink-0 text-subtle" />
      <input
        value={value}
        onChange={(event) => setValue(formatCodeInput(event.target.value))}
        placeholder="Enter a room code"
        aria-label="Room code"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="go"
        className="h-10 min-w-0 flex-1 bg-transparent font-mono text-[15px] tracking-wider outline-none placeholder:font-sans placeholder:tracking-normal placeholder:text-subtle"
      />
      <button
        type="submit"
        disabled={!value || pending}
        aria-label="Join room"
        className={cn(
          "flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition",
          code ? "bg-accent text-accent-ink" : "bg-white/[0.06] text-muted",
          "disabled:opacity-50",
        )}
      >
        {pending ? <Spinner className="size-4" /> : <ArrowRight className="size-4" />}
        <span className="hidden sm:inline">Join</span>
      </button>
    </form>
  );
}
