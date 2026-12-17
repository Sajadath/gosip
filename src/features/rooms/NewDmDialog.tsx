"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquarePlus, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { sileo } from "sileo";
import { Avatar } from "@/components/ui/Avatar";
import { Dialog } from "@/components/ui/Dialog";
import { Spinner } from "@/components/ui/Spinner";
import { ApiError, roomsApi, usersApi } from "@/features/chat/api";
import { useAuth } from "@/features/auth/store";
import { useCoarsePointer } from "@/hooks/useMediaQuery";
import type { RoomInfo, UserPublic } from "@/shared/chat";

export function NewDmDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { user } = useAuth();
  const coarsePointer = useCoarsePointer();
  const [query, setQuery] = useState("");
  const [openingId, setOpeningId] = useState<string | null>(null);

  const search = useQuery({
    queryKey: ["users", "dm-search", query],
    queryFn: () => usersApi.search(query),
    enabled: open,
    staleTime: 10_000,
  });

  const startDm = async (target: UserPublic) => {
    if (openingId) return;
    setOpeningId(target.id);
    try {
      // Check cached rooms first for instant navigation without creating an empty DM row in DB
      const cached = queryClient.getQueryData<{ rooms: RoomInfo[] }>(["rooms"])?.rooms;
      const existingCached = cached?.find((r) => r.kind === "dm" && r.peer?.id === target.id);
      if (existingCached) {
        onOpenChange(false);
        setQuery("");
        router.push(existingCached.href);
        return;
      }

      const { room } = await roomsApi.lookupDm({ userId: target.id });
      onOpenChange(false);
      setQuery("");
      router.push(room ? room.href : `/dm/${target.id}`);
    } catch (err) {
      sileo.error({ title: "Couldn't open chat", description: err instanceof ApiError ? err.message : undefined });
    } finally {
      setOpeningId(null);
    }
  };

  const results = (search.data?.users ?? []).filter((u) => u.id !== user?.id);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        <span className="flex items-center gap-2">
          <MessageSquarePlus className="size-4 text-accent-text" aria-hidden="true" /> New message
        </span>
      }
      description="Find someone by @username or name. The chat is created once you send your first message."
      className="max-w-[420px]"
    >
      <div className="space-y-3">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3.5 size-4 text-subtle" aria-hidden="true" />
          <input
            type="search"
            autoFocus={!coarsePointer}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search @username or name…"
            className="h-10 w-full rounded-full bg-input-pill pl-10 pr-4 text-sm text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:ring-2 focus:ring-accent"
          />
        </div>

        <div className="max-h-72 overflow-y-auto rounded-[18px] bg-input-pill p-1.5">
          {search.isPending ? (
            <div className="flex justify-center py-8">
              <Spinner className="size-4 text-muted" />
            </div>
          ) : results.length === 0 ? (
            <p className="py-8 text-center text-xs text-subtle">
              {query.trim() ? "No users match that search." : "No other accounts yet."}
            </p>
          ) : (
            <ul className="space-y-0.5">
              {results.map((u) => (
                <li key={u.id}>
                  <button
                    type="button"
                    disabled={openingId !== null}
                    onClick={() => void startDm(u)}
                    className="flex w-full items-center gap-3 rounded-[14px] px-2.5 py-2 text-left transition-colors hover:bg-raised/85"
                  >
                    <span className="relative shrink-0">
                      <Avatar name={u.displayName} src={u.avatarUrl} className="size-10" />
                      {u.online && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0 right-0 size-2.5 rounded-full bg-online ring-2 ring-input-pill"
                        />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink" dir="auto">
                        {u.displayName}
                      </span>
                      <span className="block truncate text-xs text-subtle">
                        @{u.username}
                        {u.bio ? ` · ${u.bio}` : ""}
                      </span>
                    </span>
                    {openingId === u.id && <Spinner className="size-4 text-accent-text" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Dialog>
  );
}
