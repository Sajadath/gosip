"use client";

import {
  Bell,
  BellOff,
  Bookmark,
  Eye,
  Hash,
  Info,
  Lock,
  LogOut,
  Menu,
  MonitorPlay,
  MonitorUp,
  MoreVertical,
  Pin,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { DropdownMenu } from "radix-ui";
import type { Ref } from "react";
import { sileo } from "sileo";
import { useShallow } from "zustand/react/shallow";
import { EmojiText } from "@/components/ui/AppleEmoji";
import { Avatar } from "@/components/ui/Avatar";
import { IconButton } from "@/components/ui/IconButton";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Tip } from "@/components/ui/Tip";
import { menuContentClass, menuDangerItemClass, menuItemClass, menuSeparatorClass } from "@/components/ui/menu";
import { useAuth } from "@/features/auth/store";
import { streamEngine } from "@/features/stream/engine";
import { useStreamStore } from "@/features/stream/store";
import { cn } from "@/lib/cn";
import { EASE_SMOOTH, SPRING_BOUNCY, TRANSITION_COLLAPSE } from "@/lib/motion";
import type { RoomInfo } from "@/shared/chat";
import { roomsApi } from "../api";
import { useAudio } from "../stores/audio";
import { useRoomUi } from "../stores/room";
import {useState} from "react"
import {Search,Presentation,ListChecks} from "lucide-react"
import {History,CatchUp} from "./History"
import {Board} from "./Board"
import {NewPoll} from "./Poll"
import {ChartBar} from "lucide-react"
import { MuteMenu } from "./MuteMenu";
import { NowPlayingBar } from "./NowPlayingBar";
import { RoomStatus } from "./RoomStatus";

function LiveMembers() {
  const online = useRoomUi(useShallow((state) => state.members.filter((member) => member.online)));
  const { user } = useAuth();
  const others = online.filter((member) => member.id !== user?.id);
  const shown = others.slice(0, 3);
  const extra = others.length - shown.length;

  if (shown.length === 0) return null;

  return (
    <Tip label={`${online.length} online · view members`} side="bottom">
      <button
        type="button"
        onClick={() => useRoomUi.getState().setInfoOpen(true)}
        aria-label={`${online.length} online, view members`}
        className="hidden h-9 items-center gap-1.5 rounded-full px-2 text-muted transition-colors duration-150 hover:bg-raised hover:text-ink sm:flex"
      >
        <span className="flex -space-x-1.5">
          <AnimatePresence initial={false} mode="popLayout">
            {shown.map((member) => (
              <motion.span
                key={member.id}
                layout
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0 }}
                transition={SPRING_BOUNCY}
                className="flex rounded-full ring-2 ring-surface"
              >
                <Avatar name={member.name} src={member.avatarUrl} className="size-6 text-[9px]" />
              </motion.span>
            ))}
          </AnimatePresence>
        </span>
        {extra > 0 && <span className="text-xs font-semibold tabular-nums">+{extra}</span>}
      </button>
    </Tip>
  );
}

function PinnedBar({ room, onJump }: { room: RoomInfo; onJump: (id: string) => void }) {
  const pinned = room.pinnedMessage;
  const canUnpin =
    room.kind === "saved" ||
    room.kind === "dm" ||
    room.myRole === "owner" ||
    room.myRole === "admin";

  const unpin = async () => {
    try {
      const { room: updated } = await roomsApi.update(room.id, { pinnedMessageId: null });
      useRoomUi.getState().setRoomInfo(updated);
    } catch (error) {
      sileo.error({ title: "Couldn't unpin message", description: (error as Error).message });
    }
  };

  return (
    <AnimatePresence initial={false}>
      {pinned && (
        <motion.div
          key="pinned"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={TRANSITION_COLLAPSE}
          className="overflow-hidden"
        >
          <div className="flex items-center gap-2 border-t border-line px-3 py-1.5">
            <button
              type="button"
              onClick={() => onJump(pinned.id)}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-0.5 text-left transition-colors hover:bg-raised/60"
            >
              <Pin className="size-3.5 shrink-0 text-accent-text" aria-hidden="true" />
              <span className="w-[2px] self-stretch rounded-full bg-accent" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11px] font-semibold text-accent-text">
                  Pinned · {pinned.senderName}
                </span>
                <span className="block truncate text-xs text-muted" dir="auto">
                  {pinned.text ? (
                    <EmojiText text={pinned.text} emojiSize={14} />
                  ) : pinned.voice ? (
                    "Voice message"
                  ) : pinned.attachmentKind ? (
                    `Shared ${pinned.attachmentKind}`
                  ) : (
                    "Message"
                  )}
                </span>
              </span>
            </button>
            {canUnpin && (
              <IconButton label="Unpin message" size="icon-sm" tooltip={false} onClick={() => void unpin()}>
                <X aria-hidden="true" />
              </IconButton>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function LiveStreamBanner({ room }: { room: RoomInfo }) {
  const streams = useStreamStore((state) => state.streams);
  const mode = useStreamStore((state) => state.mode);
  const activeStreamId = useStreamStore((state) => state.activeStreamId);
  const setLayout = useStreamStore((state) => state.setLayout);

  const primary = streams[0];
  const isHosting = !!primary && mode === "hosting" && activeStreamId === primary.id;
  const isWatching = !!primary && mode === "watching" && activeStreamId === primary.id;

  return (
    <AnimatePresence initial={false}>
      {primary && (
        <motion.div
          key="live-banner"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={TRANSITION_COLLAPSE}
          className="overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2 border-t border-line bg-rose-500/10 px-3 py-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white">
                <span className="size-1.5 animate-pulse rounded-full bg-white" />
                LIVE
              </span>
              <p className="truncate text-xs font-medium text-ink" dir="auto">
                <span className="font-semibold">{primary.hostName}</span>
                <span className="text-muted"> · {primary.title}</span>
              </p>
              <span className="hidden shrink-0 items-center gap-1 text-[11px] tabular-nums text-subtle sm:inline-flex">
                <Eye className="size-3" aria-hidden="true" /> {primary.viewers.length}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {isHosting ? (
                <>
                  <button
                    type="button"
                    onClick={() => setLayout("theater")}
                    className="inline-flex h-7 items-center gap-1 rounded-full bg-surface px-2.5 text-[11px] font-semibold text-ink hover:bg-raised"
                  >
                    <MonitorPlay className="size-3" aria-hidden="true" /> Open
                  </button>
                  <button
                    type="button"
                    onClick={() => void streamEngine.stopHosting(room.id)}
                    className="inline-flex h-7 items-center gap-1 rounded-full bg-rose-600 px-2.5 text-[11px] font-semibold text-white hover:bg-rose-500"
                  >
                    <Square className="size-2.5 fill-current" aria-hidden="true" /> End
                  </button>
                </>
              ) : isWatching ? (
                <button
                  type="button"
                  onClick={() => setLayout("theater")}
                  className="inline-flex h-7 items-center gap-1 rounded-full bg-accent px-3 text-[11px] font-semibold text-accent-ink hover:bg-accent-hover"
                >
                  <MonitorPlay className="size-3" aria-hidden="true" /> Watching
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void streamEngine.joinStream(room.id, primary)}
                  className="inline-flex h-7 items-center gap-1 rounded-full bg-accent px-3 text-[11px] font-semibold text-accent-ink hover:bg-accent-hover"
                >
                  <MonitorPlay className="size-3" aria-hidden="true" /> Join
                </button>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ChatHeader({
  room,
  onJump,
  ref,
}: {
  room: RoomInfo;
  onJump: (id: string) => void;
  ref?: Ref<HTMLElement>;
}) {
  const hasTrack = useAudio((state) => !!state.track);
  const connection = useRoomUi((state) => state.connection);
  const infoOpen = useRoomUi((state) => state.infoOpen);
  const streamMode = useStreamStore((state) => state.mode);
  const setGoLiveOpen = useStreamStore((state) => state.setGoLiveOpen);
  const setStreamLayout = useStreamStore((state) => state.setLayout);
  const [tool,show]=useState("")
  const canStream = room.kind !== "saved" && !room.isDraft;
  const canMute = room.kind !== "saved" && !room.isDraft;

  return (
    <header
      ref={ref}
      className="pointer-events-none absolute inset-x-0 top-0 z-30 px-2.5 pt-[max(env(safe-area-inset-top),10px)] sm:px-4"
    >
      <div className="tg-glass pointer-events-auto mx-auto max-w-[740px] overflow-hidden rounded-[26px]">
        <div className="flex h-[52px] items-center gap-1 px-2 sm:gap-1.5 sm:px-2.5">
          <IconButton
            label="Rooms and menu"
            tooltipSide="bottom"
            onClick={() => useRoomUi.getState().setSidebarOpen(true)}
            className="lg:hidden"
          >
            <Menu aria-hidden="true" />
          </IconButton>

          <button
            type="button"
            onClick={() => {
              if (room.isDraft && room.draftPeerId) {
                useRoomUi.getState().openProfile(room.draftPeerId);
              } else {
                useRoomUi.getState().setInfoOpen(!infoOpen);
              }
            }}
            className="relative flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden rounded-full py-1 pl-0.5 pr-2 text-left transition-colors duration-150 hover:bg-raised/60"
            aria-label={`${room.title}, toggle room info`}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={`avatar-${room.id}`}
                initial={{ opacity: 0, scale: 0.88, filter: "blur(3px)" }}
                animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0, scale: 0.88, filter: "blur(3px)" }}
                transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                className="relative shrink-0"
              >
                {room.kind === "saved" ? (
                  <span className="flex size-9 items-center justify-center rounded-full bg-gradient-to-b from-[#9a86f2] to-[#745fd9] text-white">
                    <Bookmark className="size-4 fill-current" aria-hidden="true" />
                  </span>
                ) : room.kind === "lounge" ? (
                  <span className="flex size-9 items-center justify-center rounded-full bg-gradient-to-b from-[#9a86f2] to-[#745fd9] text-white">
                    <Hash className="size-4" aria-hidden="true" />
                  </span>
                ) : (
                  <Avatar name={room.title} src={room.avatarUrl} className="size-9 text-xs" />
                )}
                {(room.kind !== "saved" || connection === "reconnecting") && (
                  <span
                    className={cn(
                      "absolute bottom-0 right-0 size-2.5 rounded-full ring-2 ring-surface transition-colors",
                      connection === "reconnecting" ? "bg-warning" : "bg-online",
                    )}
                    aria-hidden="true"
                  />
                )}
              </motion.span>
            </AnimatePresence>
            <span className="min-w-0 flex-1">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={`title-${room.id}`}
                  initial={{ opacity: 0, y: 4, filter: "blur(2px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: -4, filter: "blur(2px)" }}
                  transition={{ duration: 0.18, ease: EASE_SMOOTH }}
                  className="flex items-center gap-1.5"
                >
                  <span className="truncate text-[14.5px] font-semibold leading-tight tracking-tight text-ink" dir="auto">
                    {room.title}
                  </span>
                  {room.kind === "group" && room.hasPassword && (
                    <Lock className="size-3 shrink-0 text-subtle" aria-label="Password protected" />
                  )}
                  {room.muted && (
                    <BellOff className="size-3 shrink-0 text-subtle" aria-label="Muted" />
                  )}
                </motion.span>
              </AnimatePresence>
              <RoomStatus room={room} />
            </span>
          </button>

          {room.kind !== "saved" && room.kind !== "dm" && <LiveMembers />}

          {canMute && (
            <MuteMenu
              room={room}
              trigger={
                <IconButton
                  label={room.muted ? "Unmute notifications" : "Mute notifications"}
                  tooltipSide="bottom"
                  className={cn(room.muted && "text-subtle hover:text-ink")}
                >
                  {room.muted ? <BellOff aria-hidden="true" /> : <Bell aria-hidden="true" />}
                </IconButton>
              }
            />
          )}

          {canStream && (
            <IconButton
              label={streamMode === "hosting" ? "Open your live stream" : "Go live"}
              tooltipSide="bottom"
              onClick={() => {
                if (streamMode === "hosting") setStreamLayout("theater");
                else setGoLiveOpen(true);
              }}
              className={cn(
                streamMode === "hosting" && "bg-rose-600/20 text-rose-400 hover:bg-rose-600/30 hover:text-rose-300",
              )}
            >
              <MonitorUp aria-hidden="true" />
            </IconButton>
          )}

          <ThemeToggle className="hidden sm:inline-flex" />

          {!room.isDraft && (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <IconButton
                  label="Room menu"
                  tooltipSide="bottom"
                  className={cn(infoOpen && "bg-accent-subtle text-accent-text hover:bg-accent-subtle hover:text-accent-text")}
                >
                  <MoreVertical aria-hidden="true" />
                </IconButton>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content className={cn(menuContentClass, "w-52")} align="end" sideOffset={8} collisionPadding={12}>
                <DropdownMenu.Item className={menuItemClass} onSelect={()=>show("search")}><Search size={16}/>Search messages</DropdownMenu.Item>
                <DropdownMenu.Item className={menuItemClass} onSelect={()=>show("board")}><Presentation size={16}/>Whiteboard</DropdownMenu.Item>
                <DropdownMenu.Item className={menuItemClass} onSelect={()=>show("poll")}><ChartBar size={16}/>New poll</DropdownMenu.Item>
                <DropdownMenu.Item className={menuItemClass} onSelect={()=>show("catch")}><ListChecks size={16}/>Catch me up</DropdownMenu.Item>
                  <DropdownMenu.Item
                    className={menuItemClass}
                    onSelect={() => useRoomUi.getState().setInfoOpen(!infoOpen)}
                  >
                    <Info aria-hidden="true" />
                    {infoOpen ? "Close room info" : room.kind === "dm" ? "Chat info" : "Room info"}
                  </DropdownMenu.Item>

                  {room.kind === "dm" && (
                    <>
                      <DropdownMenu.Separator className={menuSeparatorClass} />
                      <DropdownMenu.Item
                        className={cn(menuItemClass, menuDangerItemClass)}
                        onSelect={() => useRoomUi.getState().askRoomAction({ room, mode: "delete" })}
                      >
                        <Trash2 aria-hidden="true" /> Delete chat
                      </DropdownMenu.Item>
                    </>
                  )}

                  {room.kind === "group" && (
                    <>
                      <DropdownMenu.Separator className={menuSeparatorClass} />
                      <DropdownMenu.Item
                        className={cn(menuItemClass, menuDangerItemClass)}
                        onSelect={() => useRoomUi.getState().askRoomAction({ room, mode: "leave" })}
                      >
                        <LogOut aria-hidden="true" /> Leave group
                      </DropdownMenu.Item>
                      {room.myRole === "owner" && (
                        <DropdownMenu.Item
                          className={cn(menuItemClass, menuDangerItemClass)}
                          onSelect={() => useRoomUi.getState().askRoomAction({ room, mode: "delete" })}
                        >
                          <Trash2 aria-hidden="true" /> Delete group
                        </DropdownMenu.Item>
                      )}
                    </>
                  )}

                  {room.kind === "saved" && (
                    <>
                      <DropdownMenu.Separator className={menuSeparatorClass} />
                      <DropdownMenu.Item
                        className={cn(menuItemClass, menuDangerItemClass)}
                        onSelect={() => useRoomUi.getState().askRoomAction({ room, mode: "delete" })}
                      >
                        <Trash2 aria-hidden="true" /> Clear saved messages
                      </DropdownMenu.Item>
                    </>
                  )}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          )}
        </div>
        {tool==="search"&&<History room={room} close={()=>show("")} jump={onJump}/>}
        {tool==="board"&&<Board room={room.id} close={()=>show("")}/>}
        {tool==="poll"&&<NewPoll room={room.id} close={()=>show("")}/>}
        <CatchUp key={room.id} room={room} open={tool==="catch"} close={()=>show("")}/>
        <LiveStreamBanner room={room} />
        <PinnedBar room={room} onJump={onJump} />
        <AnimatePresence initial={false}>{hasTrack && <NowPlayingBar key="player" />}</AnimatePresence>
      </div>
    </header>
  );
}
