import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { Message, MessagePage, Room, RoomInfo } from "@/shared/chat";

export type MessagesData = InfiniteData<MessagePage, string | null>;
export type RoomsData = { rooms: RoomInfo[] };

export const ROOMS_QUERY_KEY = ["rooms"] as const;
export const messagesKey = (room: Room) => ["messages", room] as const;

export function sortRooms(rooms: RoomInfo[]): RoomInfo[] {
  return [...rooms].sort((a, b) => {
    const aTime = a.lastMessage?.createdAt ?? a.updatedAt ?? a.createdAt ?? "";
    const bTime = b.lastMessage?.createdAt ?? b.updatedAt ?? b.createdAt ?? "";
    if (aTime !== bTime) return bTime.localeCompare(aTime);
    if (a.kind === "saved") return -1;
    if (b.kind === "saved") return 1;
    if (a.kind === "lounge") return -1;
    if (b.kind === "lounge") return 1;
    return a.title.localeCompare(b.title);
  });
}

export function upsertRoomInCache(client: QueryClient, room: RoomInfo) {
  client.setQueryData<RoomsData>(ROOMS_QUERY_KEY, (data) => {
    if (!data) return { rooms: [room] };
    const exists = data.rooms.some((r) => r.id === room.id);
    const next = exists ? data.rooms.map((r) => (r.id === room.id ? { ...r, ...room } : r)) : [room, ...data.rooms];
    return { rooms: sortRooms(next) };
  });
}

export function patchRoomInCache(client: QueryClient, roomId: Room, patch: (room: RoomInfo) => RoomInfo) {
  client.setQueryData<RoomsData>(ROOMS_QUERY_KEY, (data) => {
    if (!data) return data;
    let changed = false;
    const next = data.rooms.map((r) => {
      if (r.id !== roomId) return r;
      changed = true;
      return patch(r);
    });
    if (!changed) return data;
    return { rooms: sortRooms(next) };
  });
}

export function patchUserPresenceInRoomsCache(
  client: QueryClient,
  userId: string,
  online: boolean,
  lastSeenAt: string,
) {
  client.setQueryData<RoomsData>(ROOMS_QUERY_KEY, (data) => {
    if (!data) return data;
    let changed = false;
    const next = data.rooms.map((r) => {
      if (r.kind !== "dm" || r.peer?.id !== userId) return r;
      changed = true;
      return { ...r, peer: { ...r.peer, online, lastSeenAt } };
    });
    return changed ? { rooms: next } : data;
  });
}

export function removeRoomFromCache(client: QueryClient, roomId: Room) {
  client.setQueryData<RoomsData>(ROOMS_QUERY_KEY, (data) => {
    if (!data) return data;
    return { rooms: data.rooms.filter((r) => r.id !== roomId) };
  });
}

/** Inserts or replaces a message. New messages land at the end of the newest page. */
export function upsertMessage(client: QueryClient, room: Room, message: Message) {
  client.setQueryData<MessagesData>(messagesKey(room), (data) => {
    if (!data) return data;
    let found = false;
    const pages = data.pages.map((page) => {
      const index = page.messages.findIndex((item) => item.id === message.id);
      if (index === -1) return page;
      found = true;
      const messages = page.messages.slice();
      messages[index] = message;
      return { ...page, messages };
    });
    if (found) return { ...data, pages };
    const [newest, ...older] = pages;
    return { ...data, pages: [{ ...newest, messages: [...newest.messages, message] }, ...older] };
  });
}

/** Seeds a brand-new room's message cache (e.g. right after converting a draft DM into a real DM). */
export function seedRoomMessages(client: QueryClient, room: Room, message: Message) {
  const existing = client.getQueryData<MessagesData>(messagesKey(room));
  if (existing) {
    upsertMessage(client, room, message);
    return;
  }
  client.setQueryData<MessagesData>(messagesKey(room), {
    pages: [{ messages: [message], nextCursor: null }],
    pageParams: [null],
  });
}

export function removeMessage(client: QueryClient, room: Room, id: string) {
  client.setQueryData<MessagesData>(messagesKey(room), (data) => {
    if (!data) return data;
    return {
      ...data,
      pages: data.pages.map((page) =>
        page.messages.some((item) => item.id === id)
          ? { ...page, messages: page.messages.filter((item) => item.id !== id) }
          : page,
      ),
    };
  });
}

export function patchMessage(client: QueryClient, room: Room, id: string, patch: (message: Message) => Message) {
  client.setQueryData<MessagesData>(messagesKey(room), (data) => {
    if (!data) return data;
    return {
      ...data,
      pages: data.pages.map((page) => {
        const index = page.messages.findIndex((item) => item.id === id);
        if (index === -1) return page;
        const messages = page.messages.slice();
        messages[index] = patch(messages[index]);
        return { ...page, messages };
      }),
    };
  });
}

export function findMessage(client: QueryClient, room: Room, id: string) {
  const data = client.getQueryData<MessagesData>(messagesKey(room));
  for (const page of data?.pages ?? []) {
    const match = page.messages.find((item) => item.id === id);
    if (match) return match;
  }
  return undefined;
}

/** Pages are newest-first, each page oldest-first; this yields one chronological list. */
export function flattenPages(data: MessagesData | undefined): Message[] {
  if (!data) return [];
  const result: Message[] = [];
  for (let i = data.pages.length - 1; i >= 0; i--) result.push(...data.pages[i].messages);
  return result;
}

export function olderMessageCount(data: MessagesData | undefined) {
  if (!data) return 0;
  return data.pages.slice(1).reduce((sum, page) => sum + page.messages.length, 0);
}
