"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Lock, Plus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/features/auth/store";
import { roomsApi } from "@/features/chat/api";
import { CreateRoomDialog } from "./CreateRoomDialog";
import { JoinRoomForm } from "./JoinRoomForm";

export function PrivateRooms() {
  const { user } = useAuth();
  const [creating, setCreating] = useState(false);

  const roomsQuery = useQuery({
    queryKey: ["rooms"],
    queryFn: () => roomsApi.list(),
    enabled: !!user,
    staleTime: 15_000,
  });

  const groups = (roomsQuery.data?.rooms ?? []).filter((r) => r.kind === "group");

  return (
    <div className="w-full text-left">
      <div className="flex items-center justify-between gap-2 pb-2.5">
        <p className="text-xs font-medium text-muted">Groups</p>
        <Button size="sm" variant="secondary" onClick={() => setCreating(true)}>
          <Plus className="size-3.5 text-accent-text" aria-hidden="true" />
          New group
        </Button>
      </div>

      <JoinRoomForm />

      <AnimatePresence initial={false}>
        {groups.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <p className="mt-4 text-xs font-medium text-subtle">Your groups</p>
            <ul className="mt-1.5 max-h-48 divide-y divide-line overflow-y-auto overscroll-contain rounded-2xl border border-line bg-canvas">
              {groups.map((room) => (
                <li key={room.id} className="group flex items-center transition-colors duration-100 hover:bg-raised/70">
                  <Link href={room.href} className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2.5">
                    <Avatar name={room.title} src={room.avatarUrl} className="size-9 text-xs" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1 truncate text-sm font-medium text-ink" dir="auto">
                        <span className="truncate">{room.title}</span>
                        {room.hasPassword && <Lock className="size-3 shrink-0 text-subtle" aria-label="Password protected" />}
                      </span>
                      <span className="block truncate text-xs text-subtle">
                        {room.memberCount ?? 1} {(room.memberCount ?? 1) === 1 ? "member" : "members"}
                        {room.inviteCode ? ` · ${room.inviteCode}` : ""}
                      </span>
                    </span>
                    <ChevronRight
                      className="size-4 shrink-0 text-subtle transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-ink"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>

      <CreateRoomDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}
