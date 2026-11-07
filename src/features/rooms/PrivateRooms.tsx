"use client";

import { ChevronRight, Lock, Plus, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { formatRelative } from "@/lib/format";
import { CreateRoomDialog } from "./CreateRoomDialog";
import { JoinRoomForm } from "./JoinRoomForm";
import { useRecentRooms } from "./store";

export function PrivateRooms() {
  const rooms = useRecentRooms((state) => state.rooms);
  const forget = useRecentRooms((state) => state.forget);
  const [creating, setCreating] = useState(false);
  const [now] = useState(() => Date.now());

  return (
    <div className="w-full text-left">
      <div className="flex items-center gap-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-subtle">
        <span className="h-px flex-1 bg-line" />
        or go private
        <span className="h-px flex-1 bg-line" />
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-[auto_1fr]">
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="group flex h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-white/[0.06] px-4 text-sm font-semibold ring-1 ring-inset ring-line-strong transition hover:bg-white/[0.09]"
        >
          <Plus className="size-4 text-accent transition-transform group-hover:rotate-90" />
          Create private room
        </button>
        <JoinRoomForm />
      </div>

      <AnimatePresence initial={false}>
        {rooms.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <p className="mt-5 text-xs font-medium text-subtle">Your rooms</p>
            <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto overscroll-contain pr-1">
              <AnimatePresence initial={false}>
                {rooms.map((room) => (
                  <motion.li
                    key={room.id}
                    layout
                    exit={{ opacity: 0, x: -12 }}
                    className="group flex items-center gap-1 rounded-2xl bg-white/[0.025] ring-1 ring-inset ring-line transition hover:bg-white/[0.05]"
                  >
                    <Link href={room.href} className="flex min-w-0 flex-1 items-center gap-3 p-2.5">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent/10 ring-1 ring-inset ring-accent/20">
                        <Lock className="size-4 text-accent" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium" dir="auto">
                          {room.title}
                        </span>
                        <span className="block truncate font-mono text-[11px] text-subtle">
                          {room.id} · {formatRelative(room.visitedAt, now)}
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-subtle transition group-hover:translate-x-0.5 group-hover:text-ink" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => forget(room.id)}
                      aria-label={`Remove ${room.title} from your rooms`}
                      className="mr-1.5 flex size-8 shrink-0 items-center justify-center rounded-full text-subtle transition hover:bg-white/[0.08] hover:text-ink [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
                    >
                      <X className="size-4" />
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>

      <CreateRoomDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}
