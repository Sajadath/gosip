"use client";

import { ChevronLeft, Download, Hash, Lock, PencilLine, Plus, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { DropdownMenu } from "radix-ui";
import { useState, type Ref } from "react";
import { useShallow } from "zustand/react/shallow";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClass } from "@/components/ui/Button";
import { Tip } from "@/components/ui/Tip";
import { menuContentClass, menuItemClass, menuSeparatorClass } from "@/components/ui/menu";
import { NameDialog } from "@/features/identity/NameDialog";
import { useIdentity } from "@/features/identity/store";
import { useInstallPrompt } from "@/features/pwa/store";
import { CreateRoomDialog } from "@/features/rooms/CreateRoomDialog";
import { cn } from "@/lib/cn";
import type { RoomInfo } from "@/shared/chat";
import { useAudio } from "../stores/audio";
import { useRoomUi } from "../stores/room";
import { NowPlayingBar } from "./NowPlayingBar";
import { RoomStatus } from "./RoomStatus";

function ProfileMenu() {
  const name = useIdentity((state) => state.name);
  const canInstall = useInstallPrompt((state) => !!state.deferred);
  const install = useInstallPrompt((state) => state.install);
  const [renaming, setRenaming] = useState(false);
  const [creating, setCreating] = useState(false);

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            aria-label="Your profile"
            className="rounded-full p-0.5 ring-1 ring-transparent transition hover:ring-line-strong data-[state=open]:ring-accent/50"
          >
            <Avatar name={name || "?"} className="size-9" />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content className={menuContentClass} align="end" sideOffset={8} collisionPadding={12}>
            <div className="flex items-center gap-3 px-3 py-2">
              <Avatar name={name || "?"} />
              <div className="min-w-0">
                <p className="text-[11px] text-subtle">Chatting as</p>
                <p className="truncate text-sm font-semibold" dir="auto">
                  {name}
                </p>
              </div>
            </div>
            <DropdownMenu.Separator className={menuSeparatorClass} />
            <DropdownMenu.Item className={menuItemClass} onSelect={() => setRenaming(true)}>
              <PencilLine /> Change name
            </DropdownMenu.Item>
            <DropdownMenu.Item className={menuItemClass} onSelect={() => useRoomUi.getState().setInfoOpen(true)}>
              <UserPlus /> Invite people
            </DropdownMenu.Item>
            <DropdownMenu.Item className={menuItemClass} onSelect={() => setCreating(true)}>
              <Plus /> New private room
            </DropdownMenu.Item>
            {canInstall && (
              <DropdownMenu.Item className={menuItemClass} onSelect={() => void install()}>
                <Download /> Install app
              </DropdownMenu.Item>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <NameDialog open={renaming} onOpenChange={setRenaming} />
      <CreateRoomDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}

/** Stacked avatars of who's here right now; opens the member list. */
function LiveMembers() {
  const online = useRoomUi(useShallow((state) => state.members.filter((member) => member.online)));
  const clientId = useIdentity((state) => state.clientId);
  const others = online.filter((member) => member.id !== clientId);
  const shown = others.slice(0, 3);
  const extra = others.length - shown.length;

  return (
    <Tip label={others.length ? `${online.length} online · see members` : "Members"} side="bottom">
      <button
        type="button"
        onClick={() => useRoomUi.getState().setInfoOpen(true)}
        aria-label="Members"
        className="flex h-10 items-center gap-1.5 rounded-full px-2 text-muted transition hover:bg-white/[0.06] hover:text-ink"
      >
        {shown.length === 0 ? (
          <Users className="size-5" />
        ) : (
          <span className="flex -space-x-2.5">
            <AnimatePresence initial={false} mode="popLayout">
              {shown.map((member) => (
                <motion.span
                  key={member.id}
                  layout
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.4, opacity: 0 }}
                  className="rounded-full ring-2 ring-surface"
                >
                  <Avatar name={member.name} className="size-7 text-[10px]" />
                </motion.span>
              ))}
            </AnimatePresence>
          </span>
        )}
        {extra > 0 && <span className="text-xs font-semibold tabular-nums">+{extra}</span>}
      </button>
    </Tip>
  );
}

export function ChatHeader({ room, ref }: { room: RoomInfo; ref?: Ref<HTMLElement> }) {
  const hasTrack = useAudio((state) => !!state.track);
  const connection = useRoomUi((state) => state.connection);
  const RoomIcon = room.kind === "lounge" ? Hash : Lock;

  return (
    <header ref={ref} className="glass absolute inset-x-0 top-0 z-30 border-b border-line pt-safe">
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-1.5 px-2 sm:gap-2 sm:px-5">
        <Tip label="Home" side="bottom">
          <Link href="/" aria-label="Back to home" className={buttonClass({ variant: "ghost", size: "icon" })}>
            <ChevronLeft />
          </Link>
        </Tip>

        <button
          type="button"
          onClick={() => useRoomUi.getState().setInfoOpen(true)}
          className="-ml-1 flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-1 pr-2 text-left transition hover:bg-white/[0.04]"
          aria-label={`${room.title}, room info and members`}
        >
          <span className="relative flex size-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-accent/30 to-accent/5 ring-1 ring-inset ring-accent/25">
            <RoomIcon className="size-[18px] text-accent" />
            <span
              className={cn(
                "absolute -bottom-0.5 -right-0.5 size-3 rounded-full ring-[3px] ring-surface transition-colors",
                connection === "online" ? "bg-accent" : "bg-amber-300",
              )}
            />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold leading-tight tracking-tight" dir="auto">
              {room.title}
            </span>
            <RoomStatus kind={room.kind} />
          </span>
        </button>

        <LiveMembers />
        <ProfileMenu />
      </div>
      <AnimatePresence initial={false}>{hasTrack && <NowPlayingBar key="player" />}</AnimatePresence>
    </header>
  );
}
