"use client";

import { Mic } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { useShallow } from "zustand/react/shallow";
import type { RoomKind } from "@/shared/chat";
import { selectOnlineCount, useRoomUi } from "../stores/room";

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-[3px]" aria-hidden>
      {[0, 150, 300].map((delay) => (
        <span key={delay} className="size-1 animate-typing rounded-full bg-accent" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  );
}

function activityLabel(names: string[], verb: string, plural: string) {
  if (names.length === 1) return `${names[0]} is ${verb}`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are ${plural}`;
  return `${names.length} people are ${plural}`;
}

export function RoomStatus({ kind }: { kind: RoomKind }) {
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
  if (connection !== "online") {
    key = connection;
    content = (
      <span className="flex items-center gap-1.5 text-amber-300/90">
        <span className="size-1.5 animate-pulse rounded-full bg-amber-300" />
        {connection === "connecting" ? "Connecting…" : "Reconnecting…"}
      </span>
    );
  } else if (recorders.length > 0) {
    key = "recording";
    content = (
      <span className="flex min-w-0 items-center gap-1.5 text-accent">
        <Mic className="size-3 shrink-0 animate-pulse" />
        <span className="truncate">{activityLabel(recorders, "recording audio", "recording audio")}</span>
      </span>
    );
  } else if (typers.length > 0) {
    key = "typing";
    content = (
      <span className="flex min-w-0 items-center gap-1.5 text-accent">
        <TypingDots />
        <span className="truncate">{activityLabel(typers, "typing", "typing")}</span>
      </span>
    );
  } else {
    key = "online";
    const label =
      kind === "lounge"
        ? online <= 1
          ? "Just you here"
          : `${online} online`
        : `${total} ${total === 1 ? "member" : "members"}${online > 0 ? ` · ${online} online` : ""}`;
    content = (
      <span className="flex items-center gap-1.5">
        <span className="relative flex size-1.5">
          <span className="absolute inset-0 animate-ping rounded-full bg-accent/70" />
          <span className="relative size-1.5 rounded-full bg-accent" />
        </span>
        <span className="truncate">{label}</span>
      </span>
    );
  }

  return (
    <div className="relative h-4 overflow-hidden text-xs text-muted" aria-live="polite">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={key}
          initial={{ y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -8, opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="absolute inset-0 flex items-center"
        >
          {content}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
