"use client";

import { Lock, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { sileo } from "sileo";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useIdentity } from "@/features/identity/store";
import { roomsApi } from "@/features/chat/api";
import { LIMITS } from "@/shared/chat";
import { useRecentRooms } from "./store";

export function CreateRoomDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const name = useIdentity((state) => state.name);
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    const { clientId } = useIdentity.getState();
    try {
      const { room } = await sileo.promise(roomsApi.create({ title: title.trim() || undefined, clientId, name }), {
        loading: { title: "Creating your room…" },
        success: ({ room }) => ({ title: "Room ready", description: `Share the code ${room.id} to invite people.` }),
        error: (error) => ({ title: "Couldn't create the room", description: (error as Error).message }),
      });
      useRecentRooms.getState().remember(room);
      onOpenChange(false);
      setTitle("");
      router.push(`${room.href}?invite=1`);
    } catch {
      // surfaced by the promise toast
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        <span className="flex items-center gap-2">
          <Lock className="size-4 text-accent" /> New private room
        </span>
      }
      description="Only people with the room code or link can join. You'll get a code to share right after."
    >
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-muted">Room name (optional)</span>
          <input
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={LIMITS.maxRoomTitleLength}
            dir="auto"
            placeholder={name ? `${name}'s room` : "Weekend plans"}
            className="h-11 w-full rounded-2xl bg-white/[0.05] px-3.5 text-[15px] outline-none ring-1 ring-inset ring-line-strong transition placeholder:text-subtle focus:bg-white/[0.07] focus:ring-accent/50"
          />
        </label>
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending || !name}>
          <Sparkles className="size-4" />
          {pending ? "Creating…" : "Create room"}
        </Button>
      </form>
    </Dialog>
  );
}
