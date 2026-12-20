"use client";

import { infiniteQueryOptions, useInfiniteQuery } from "@tanstack/react-query";
import type { Room } from "@/shared/chat";
import { chatApi } from "../api";
import { flattenPages, messagesKey, type MessagesData } from "../cache";
import { useRoomUi } from "../stores/room";

export function isDraftRoomId(room: Room) {
  return room.startsWith("draft_dm_");
}

export function messageOptions(room: Room) {
  return infiniteQueryOptions({
    queryKey: messagesKey(room),
    queryFn: ({ pageParam, signal }) => chatApi.list(room, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    staleTime: Infinity,
  });
}

export function useMessages(room: Room) {
  const isDraft = isDraftRoomId(room);
  const connected = useRoomUi((state) => state.connection === "online");

  const query = useInfiniteQuery({
    ...messageOptions(room),
    enabled: !isDraft,
    // Realtime keeps the cache fresh; poll only while the live connection is down.
    refetchInterval: isDraft || connected ? false : 15_000,
    staleTime: Infinity,
  });

  if (isDraft) {
    return {
      ...query,
      isPending: false,
      error: null,
      hasNextPage: false,
      isFetchingNextPage: false,
      messages: flattenPages(query.data as MessagesData | undefined),
    };
  }

  return { ...query, messages: flattenPages(query.data as MessagesData | undefined) };
}
