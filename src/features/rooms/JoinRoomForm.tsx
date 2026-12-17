"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, KeyRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { sileo } from "sileo";
import { Spinner } from "@/components/ui/Spinner";
import { ApiError, extractPasswordPreview, roomsApi } from "@/features/chat/api";
import { cn } from "@/lib/cn";
import { normalizeRoomCode, type RoomJoinPreview } from "@/shared/chat";
import { RoomPasswordDialog } from "./RoomPasswordGate";

function formatCodeInput(raw: string) {
  if (raw.includes("/")) return raw;
  const compact = raw.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12);
  return compact.match(/.{1,4}/g)?.join("-") ?? "";
}

export function JoinRoomForm({ className }: { className?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [passwordPrompt, setPasswordPrompt] = useState<{ code: string; preview: RoomJoinPreview } | null>(null);
  const code = normalizeRoomCode(value);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!code) {
      sileo.warning({ title: "Check the code", description: "Group invite codes look like k7mq-2xpa-9tfz." });
      return;
    }
    setPending(true);
    try {
      const { room } = await roomsApi.join(code);
      await queryClient.invalidateQueries({ queryKey: ["rooms"] });
      router.push(room.href);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        router.push(`/auth?next=${encodeURIComponent(`/r/${code}`)}`);
        return;
      }
      const preview = extractPasswordPreview(error);
      if (preview) {
        setPasswordPrompt({ code, preview });
        setPending(false);
        return;
      }
      sileo.error({
        title: error instanceof ApiError && error.status === 404 ? "Group not found" : "Couldn't join group",
        description:
          error instanceof ApiError && error.status === 404
            ? "No group uses that invite code. Double-check it and try again."
            : (error as Error).message,
      });
      setPending(false);
    }
  };

  return (
    <>
      <form
        onSubmit={submit}
        className={cn(
          "flex items-center gap-2 rounded-full bg-input-pill p-1 pl-3.5 ring-1 ring-inset ring-line transition-[background-color,box-shadow] duration-150 focus-within:bg-surface focus-within:ring-accent",
          className,
        )}
      >
        <KeyRound className="size-4 shrink-0 text-subtle" aria-hidden="true" />
        <input
          name="roomCode"
          value={value}
          onChange={(event) => setValue(formatCodeInput(event.target.value))}
          placeholder="Invite code (e.g. k7mq-2xpa-9tfz)…"
          aria-label="Group invite code"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="go"
          className="h-9 min-w-0 flex-1 bg-transparent font-mono text-sm tracking-wide text-ink outline-none placeholder:font-sans placeholder:tracking-normal placeholder:text-subtle"
        />
        <button
          type="submit"
          disabled={!value || pending}
          aria-label="Join group"
          className={cn(
            "flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors duration-150",
            code ? "bg-accent text-accent-ink hover:bg-accent-hover" : "bg-surface text-muted",
            "disabled:opacity-50",
          )}
        >
          {pending ? <Spinner className="size-3.5" /> : <ArrowRight className="size-3.5" aria-hidden="true" />}
          <span className="hidden sm:inline">Join</span>
        </button>
      </form>

      <RoomPasswordDialog
        preview={passwordPrompt?.preview ?? null}
        inviteCode={passwordPrompt?.code ?? null}
        onClose={() => setPasswordPrompt(null)}
      />
    </>
  );
}
