"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Eye, EyeOff, Lock, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { sileo } from "sileo";
import { Avatar } from "@/components/ui/Avatar";
import { Button, buttonClass } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Spinner } from "@/components/ui/Spinner";
import { ApiError, roomsApi } from "@/features/chat/api";
import { LIMITS, type RoomJoinPreview } from "@/shared/chat";

function PasswordInput({
  value,
  onChange,
  autoFocus,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
  error?: string | null;
}) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <div className="relative flex items-center">
        <Lock className="pointer-events-none absolute left-3.5 size-4 text-subtle" aria-hidden="true" />
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoFocus={autoFocus}
          autoComplete="off"
          maxLength={LIMITS.maxRoomPasswordLength}
          placeholder="Enter room password…"
          aria-label="Room password"
          required
          className="h-11 w-full rounded-full bg-input-pill pl-10 pr-11 text-sm text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:ring-2 focus:ring-accent"
        />
        <button
          type="button"
          onClick={() => setShow((prev) => !prev)}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute right-2 flex size-8 items-center justify-center rounded-full text-subtle transition-colors hover:bg-raised hover:text-ink"
        >
          {show ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
        </button>
      </div>
      {error && <p className="mt-2 text-center text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}

/** Full-screen unlock page shown when navigating directly to /r/[code] for a password-protected room. */
export function RoomPasswordGate({
  preview,
  inviteCode,
}: {
  preview: RoomJoinPreview;
  inviteCode: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password || pending) return;
    setPending(true);
    setError(null);
    try {
      const { room } = await roomsApi.join(inviteCode, password);
      await queryClient.invalidateQueries({ queryKey: ["rooms"] });
      sileo.success({ title: `Joined "${room.title}"` });
      router.replace(room.href);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not unlock room");
      setPending(false);
    }
  };

  return (
    <main className="tg-wallpaper flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="tg-glass relative z-[1] w-full max-w-[400px] rounded-[28px] p-6">
        <div className="flex flex-col items-center text-center">
          <div className="relative">
            <Avatar name={preview.title} src={preview.avatarUrl} className="size-16 text-xl shadow-md" />
            <span className="absolute -bottom-1 -right-1 flex size-7 items-center justify-center rounded-full bg-accent text-accent-ink ring-2 ring-surface">
              <Lock className="size-3.5" aria-hidden="true" />
            </span>
          </div>
          <h1 className="mt-3.5 text-lg font-semibold tracking-tight text-ink" dir="auto">
            {preview.title}
          </h1>
          {preview.description && (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted" dir="auto">
              {preview.description}
            </p>
          )}
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-raised/80 px-2.5 py-1 text-[11px] font-medium text-muted">
            <Users className="size-3" aria-hidden="true" />
            {preview.memberCount} {preview.memberCount === 1 ? "member" : "members"} · Private room
          </span>
        </div>

        <form onSubmit={submit} className="mt-5 space-y-3.5">
          <PasswordInput
            value={password}
            onChange={(v) => {
              setPassword(v);
              if (error) setError(null);
            }}
            autoFocus
            error={error}
          />
          <Button type="submit" variant="primary" size="lg" disabled={!password || pending} className="w-full">
            {pending ? (
              <Spinner className="size-4" />
            ) : (
              <>
                Unlock &amp; enter room <ArrowRight className="size-4" aria-hidden="true" />
              </>
            )}
          </Button>
          <div className="flex justify-center pt-1">
            <Link href="/chat" className={buttonClass({ variant: "ghost", size: "sm" })}>
              Back to chats
            </Link>
          </div>
        </form>
      </div>
    </main>
  );
}

/** Modal prompt shown when joining a password-protected room by invite code from sidebar or JoinRoomForm. */
export function RoomPasswordDialog({
  preview,
  inviteCode,
  onClose,
  onJoined,
}: {
  preview: RoomJoinPreview | null;
  inviteCode: string | null;
  onClose: () => void;
  onJoined?: (href: string) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setPassword("");
      setError(null);
      onClose();
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!inviteCode || !password || pending) return;
    setPending(true);
    setError(null);
    try {
      const { room } = await roomsApi.join(inviteCode, password);
      await queryClient.invalidateQueries({ queryKey: ["rooms"] });
      sileo.success({ title: `Joined "${room.title}"` });
      setPassword("");
      onClose();
      if (onJoined) onJoined(room.href);
      else router.push(room.href);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Incorrect room password");
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog
      open={!!preview && !!inviteCode}
      onOpenChange={handleOpenChange}
      title={
        <span className="flex items-center gap-2">
          <Lock className="size-4 text-accent-text" aria-hidden="true" /> Enter room password
        </span>
      }
      description={
        preview
          ? `"${preview.title}" is a password-protected private room (${preview.memberCount} ${preview.memberCount === 1 ? "member" : "members"}).`
          : undefined
      }
      className="max-w-[400px]"
    >
      {preview && (
        <form onSubmit={submit} className="space-y-4">
          <div className="flex items-center gap-3 rounded-[16px] bg-input-pill p-2.5">
            <Avatar name={preview.title} src={preview.avatarUrl} className="size-10 text-xs" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink" dir="auto">
                {preview.title}
              </p>
              <p className="truncate text-xs text-subtle">
                {preview.description || `${preview.memberCount} members`}
              </p>
            </div>
          </div>

          <PasswordInput
            value={password}
            onChange={(v) => {
              setPassword(v);
              if (error) setError(null);
            }}
            autoFocus
            error={error}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!password || pending}>
              {pending ? <Spinner className="size-4" /> : "Join room"}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
