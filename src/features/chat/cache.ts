import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { Message, MessagePage, Room } from "@/shared/chat";

export type MessagesData = InfiniteData<MessagePage, string | null>;

export const messagesKey = (room: Room) => ["messages", room] as const;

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
