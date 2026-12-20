"use client";

import { Mic } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { useShallow } from "zustand/react/shallow";
import { formatRelative } from "@/lib/format";
import { EASE_SMOOTH } from "@/lib/motion";
import type { RoomInfo } from "@/shared/chat";
import { selectOnlineCount, useRoomUi } from "../stores/room";

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-[3px]" aria-hidden="true">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="size-1 animate-typing rounded-full bg-accent-text"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}

function activityLabel(names: string[], verb: string, plural: string) {
  if (names.length === 1) return `${names[0]} is ${verb}`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are ${plural}`;
  return `${names.length} people are ${plural}`;
}

export function RoomStatus({ room }: { room: RoomInfo }) {
  const connection = useRoomUi((state) => state.connection);
  const online = useRoomUi(selectOnlineCount);
  const total = useRoomUi((state) => state.members.length);
  const typers = useRoomUi(
    useShallow((state) => Object.values(state.typing).filter((entry) => entry.activity === "typing").map((entry) => entry.name)),
  );
  const recorders = useRoomUi(
    useShallow((state) =>
      Object.values(state.typing).filter((entry) => entry.activity === "recording").map((entry) => entry.name),
    ),
  );

  let key: string;
  let content: ReactNode;
  if (connection === "reconnecting") {
    key = connection;
    content = (
      <span className="flex items-center gap-1.5 text-warning">
        <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
        Reconnecting…
      </span>
    );
  } else if (recorders.length > 0) {
    key = "recording";
    content = (
      <span className="flex min-w-0 items-center gap-1.5 text-accent-text">
        <Mic className="size-3 shrink-0" aria-hidden="true" />
        <span className="truncate">{activityLabel(recorders, "recording audio", "recording audio")}</span>
      </span>
    );
  } else if (typers.length > 0) {
    key = "typing";
    content = (
      <span className="flex min-w-0 items-center gap-1.5 text-accent-text">
        <TypingDots />
        <span className="truncate">{activityLabel(typers, "typing", "typing")}</span>
      </span>
    );
  } else if (room.kind === "saved") {
    key = "saved";
    content = <span className="truncate text-muted">Cloud notes & files</span>;
  } else if (room.kind === "dm" && room.peer) {
    key = room.peer.online ? "dm-online" : "dm-offline";
    content = room.peer.online ? (
      <span className="flex items-center gap-1.5 text-accent-text">
        <span className="size-1.5 shrink-0 rounded-full bg-online" aria-hidden="true" />
        <span>online</span>
      </span>
    ) : (
      <span className="truncate text-muted">last seen {formatRelative(room.peer.lastSeenAt)}</span>
    );
  } else {
    key = "online";
    const memberTotal = total || room.memberCount || 1;
    const label =
      room.kind === "lounge"
        ? !total ? `${memberTotal} members` : online <= 1
          ? "Just you here"
          : `${online} online`
        : `${memberTotal} ${memberTotal === 1 ? "member" : "members"}${online > 0 ? ` · ${online} online` : ""}`;
    content = (
      <span className="flex items-center gap-1.5 text-muted">
        <span className="size-1.5 shrink-0 rounded-full bg-online" aria-hidden="true" />
        <span className="truncate tabular-nums">{label}</span>
      </span>
    );
  }

  return (
    <div className="relative h-4 overflow-hidden text-xs" aria-live="polite">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={`${room.id}-${key}`}
          initial={{ y: 4, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -4, opacity: 0 }}
          transition={{ duration: 0.16, ease: EASE_SMOOTH }}
          className="absolute inset-0 flex items-center"
        >
          {content}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
