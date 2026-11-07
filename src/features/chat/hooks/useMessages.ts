"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import type { Room } from "@/shared/chat";
import { chatApi } from "../api";
import { flattenPages, messagesKey, type MessagesData } from "../cache";
import { useRoomUi } from "../stores/room";

export function useMessages(room: Room) {
  const connected = useRoomUi((state) => state.connection === "online");

  const query = useInfiniteQuery({
    queryKey: messagesKey(room),
    queryFn: ({ pageParam, signal }) => chatApi.list(room, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    // Realtime keeps the cache fresh; poll only while the live connection is down.
    refetchInterval: connected ? false : 15_000,
    staleTime: Infinity,
  });

  return { ...query, messages: flattenPages(query.data as MessagesData | undefined) };
}
