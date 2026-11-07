"use client";

import { Check, Copy, Crown, Hash, Link2, Lock, QrCode, Share2, Users, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { QRCodeSVG } from "qrcode.react";
import { Dialog } from "radix-ui";
import { useEffect, useState } from "react";
import { sileo } from "sileo";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { useIdentity } from "@/features/identity/store";
import { copyText } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { formatFullDateTime, formatRelative } from "@/lib/format";
import type { Member, RoomInfo } from "@/shared/chat";
import { useRoomUi } from "../stores/room";

function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

function inviteUrl(room: RoomInfo) {
  return new URL(room.href, window.location.origin).href;
}

function InviteCard({ room }: { room: RoomInfo }) {
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [showQr, setShowQr] = useState(false);
  const isCode = room.kind === "private";
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const copy = async (what: "code" | "link") => {
    const ok = await copyText(what === "code" ? room.id : inviteUrl(room));
    if (!ok) {
      sileo.error({ title: "Couldn't access the clipboard" });
      return;
    }
    setCopied(what);
    sileo.success({ title: what === "code" ? "Room code copied" : "Invite link copied" });
    window.setTimeout(() => setCopied(null), 1_600);
  };

  const share = async () => {
    try {
      await navigator.share({
        title: room.title,
        text: isCode ? `Join "${room.title}" on Gosip with code ${room.id}` : `Join ${room.title} on Gosip`,
        url: inviteUrl(room),
      });
    } catch {
      // dismissed
    }
  };

  return (
    <section className="rounded-3xl bg-gradient-to-br from-accent/[0.12] to-white/[0.02] p-4 ring-1 ring-inset ring-accent/20">
      <p className="text-xs font-medium text-muted">{isCode ? "Invite with this code" : "Invite with this link"}</p>
      {isCode && (
        <button
          type="button"
          onClick={() => copy("code")}
          className="group mt-2 flex w-full items-center justify-between gap-3 rounded-2xl bg-black/30 px-4 py-3 text-left ring-1 ring-inset ring-white/10 transition hover:ring-accent/40"
        >
          <span className="font-mono text-xl font-semibold tracking-[0.12em] text-ink sm:text-2xl">{room.id}</span>
          <span className="flex size-8 items-center justify-center rounded-full bg-white/[0.06] text-muted transition group-hover:text-ink">
            {copied === "code" ? <Check className="size-4 text-accent" /> : <Copy className="size-4" />}
          </span>
        </button>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant={isCode ? "secondary" : "primary"} onClick={() => copy("link")}>
          {copied === "link" ? <Check className="size-3.5" /> : <Link2 className="size-3.5" />} Copy link
        </Button>
        {canShare && (
          <Button size="sm" onClick={share}>
            <Share2 className="size-3.5" /> Share
          </Button>
        )}
        <Button size="sm" variant={showQr ? "primary" : "secondary"} onClick={() => setShowQr((value) => !value)}>
          <QrCode className="size-3.5" /> QR code
        </Button>
      </div>

      <AnimatePresence initial={false}>
        {showQr && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="mt-4 flex flex-col items-center gap-2">
              <div className="rounded-2xl bg-white p-3 shadow-[0_16px_40px_-12px_rgb(0_0_0/0.8)]">
                <QRCodeSVG value={inviteUrl(room)} size={176} level="M" marginSize={0} />
              </div>
              <p className="text-[11px] text-subtle">Scan with a phone camera to join</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function MemberRow({ member, isYou, now }: { member: Member; isYou: boolean; now: number }) {
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-white/[0.03]"
    >
      <span className="relative">
        <Avatar name={member.name} className={cn("size-10", !member.online && "opacity-60 grayscale-[35%]")} />
        <span
          className={cn(
            "absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full ring-[3px] ring-elevated transition-colors",
            member.online ? "bg-accent" : "bg-subtle",
          )}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-medium" dir="auto">
            {member.name}
          </span>
          {isYou && <span className="rounded-full bg-white/[0.08] px-1.5 py-px text-[10px] font-semibold text-muted">You</span>}
          {member.owner && (
            <span className="flex items-center gap-0.5 rounded-full bg-amber-300/10 px-1.5 py-px text-[10px] font-semibold text-amber-200">
              <Crown className="size-2.5" /> Owner
            </span>
          )}
        </span>
        <span className={cn("block text-xs", member.online ? "text-accent" : "text-subtle")} title={formatFullDateTime(member.lastSeenAt)}>
          {member.online ? "Online now" : `Last seen ${formatRelative(member.lastSeenAt, now)}`}
        </span>
      </span>
    </motion.li>
  );
}

function MemberList() {
  const members = useRoomUi((state) => state.members);
  const clientId = useIdentity((state) => state.clientId);
  const now = useNow();
  const online = members.filter((member) => member.online);
  const offline = members.filter((member) => !member.online);

  const groups = [
    { label: "Online", items: online },
    { label: "Offline", items: offline },
  ].filter((group) => group.items.length > 0);

  return (
    <section>
      <h3 className="flex items-center gap-2 px-2 text-xs font-semibold uppercase tracking-wider text-subtle">
        <Users className="size-3.5" /> Members · {members.length}
      </h3>
      {members.length === 0 && <p className="px-2 py-6 text-center text-sm text-subtle">Loading members…</p>}
      {groups.map((group) => (
        <div key={group.label} className="mt-3">
          <p className="px-2 pb-1 text-[11px] font-medium text-muted">
            {group.label} — {group.items.length}
          </p>
          <ul>
            <AnimatePresence initial={false}>
              {group.items.map((member) => (
                <MemberRow key={member.id} member={member} isYou={member.id === clientId} now={now} />
              ))}
            </AnimatePresence>
          </ul>
        </div>
      ))}
    </section>
  );
}

export function RoomInfoSheet({ room }: { room: RoomInfo }) {
  const open = useRoomUi((state) => state.infoOpen);
  const setOpen = useRoomUi((state) => state.setInfoOpen);
  const RoomIcon = room.kind === "lounge" ? Hash : Lock;
  const subtitle =
    room.kind === "lounge"
      ? "Public room · anyone can join"
      : room.kind === "space"
        ? "Private space · anyone with the link"
        : `Private room${room.createdBy?.name ? ` · created by ${room.createdBy.name}` : ""}`;

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
        <Dialog.Content
          aria-describedby={undefined}
          className={cn(
            "fixed z-[101] flex flex-col bg-elevated shadow-[0_32px_80px_-16px_rgb(0_0_0/0.85)] ring-1 ring-line-strong outline-none",
            "inset-x-0 bottom-0 max-h-[88dvh] rounded-t-[28px] data-[state=open]:animate-sheet-in data-[state=closed]:animate-fade-out",
            "sm:inset-y-3 sm:left-auto sm:right-3 sm:max-h-none sm:w-[400px] sm:rounded-[28px] sm:data-[state=open]:animate-panel-in",
          )}
        >
          <span aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/15 sm:hidden" />
          <header className="flex items-start gap-3 p-5 pb-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-accent/30 to-accent/5 ring-1 ring-inset ring-accent/25">
              <RoomIcon className="size-5 text-accent" />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <Dialog.Title className="truncate text-lg font-semibold tracking-tight" dir="auto">
                {room.title}
              </Dialog.Title>
              <p className="truncate text-xs text-muted">{subtitle}</p>
            </div>
            <Dialog.Close asChild>
              <IconButton label="Close" size="icon-sm" tooltip={false}>
                <X />
              </IconButton>
            </Dialog.Close>
          </header>

          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 pb-safe sm:pb-5">
            <InviteCard room={room} />
            <MemberList />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
