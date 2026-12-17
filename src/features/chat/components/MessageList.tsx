"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { sileo } from "sileo";
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/features/auth/store";
import { useCoarsePointer } from "@/hooks/useMediaQuery";
import { dayKey } from "@/lib/format";
import type { Message, Room, RoomInfo } from "@/shared/chat";
import { flattenPages, messagesKey, type MessagesData } from "../cache";
import { useMessages } from "../hooks/useMessages";
import { useRoomUi } from "../stores/room";
import { MessageRow } from "./MessageRow";
import { PendingUploads } from "./PendingUploads";
import { EmptyState, ErrorState, ListSkeleton } from "./states";

const START_INDEX = 1_000_000;
const GROUP_WINDOW_MS = 5 * 60_000;

export interface MessageListHandle {
  scrollToBottom: (behavior?: "smooth" | "auto") => void;
  jumpTo: (id: string) => void;
}

interface ListContext {
  room: Room;
  title: string;
  topInset: number;
  bottomInset: number;
  loadingOlder: boolean;
  reachedStart: boolean;
}

function ListHeader({ context }: { context: ListContext }) {
  return (
    <div style={{ paddingTop: context.topInset + 14 }} className="flex items-center justify-center pb-2">
      {context.loadingOlder ? (
        <span className="tg-day-pill flex size-7 items-center justify-center rounded-full">
          <Spinner className="size-4" />
        </span>
      ) : context.reachedStart ? (
        <span className="tg-day-pill rounded-full px-3 py-1 text-[11px] font-medium">
          Beginning of {context.title}
        </span>
      ) : null}
    </div>
  );
}

function ListFooter({ context }: { context: ListContext }) {
  return (
    <div style={{ paddingBottom: context.bottomInset + 10 }}>
      <PendingUploads room={context.room} />
    </div>
  );
}

function sameSender(a: Message, b: Message) {
  if (a.sender.id && b.sender.id) return a.sender.id === b.sender.id;
  return a.sender.name === b.sender.name;
}

function joins(a: Message | undefined, b: Message | undefined) {
  if (!a || !b) return false;
  return (
    sameSender(a, b) &&
    dayKey(a.createdAt) === dayKey(b.createdAt) &&
    Math.abs(new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) < GROUP_WINDOW_MS
  );
}

export function MessageList({
  room,
  roomInfo,
  topInset,
  bottomInset,
  ref,
}: {
  room: Room;
  roomInfo: RoomInfo;
  topInset: number;
  bottomInset: number;
  ref?: Ref<MessageListHandle>;
}) {
  const title = roomInfo.title;
  const queryClient = useQueryClient();
  const { messages, isPending, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useMessages(room);
  const { user } = useAuth();
  const coarsePointer = useCoarsePointer();
  const virtuoso = useRef<VirtuosoHandle>(null);
  const atBottomRef = useRef(true);

  // Virtuoso keeps the scroll position stable on prepend when firstItemIndex drops by the
  // number of items added above. Track that via the index of a fixed anchor message.
  const [anchor, setAnchor] = useState<{ id: string; offset: number } | null>(null);
  let offset = anchor?.offset ?? 0;
  if (messages.length > 0) {
    const index = anchor ? messages.findIndex((message) => message.id === anchor.id) : -1;
    if (!anchor) {
      setAnchor({ id: messages[0].id, offset: 0 });
    } else if (index === -1) {
      offset = Math.min(anchor.offset, messages.length - 1);
      setAnchor({ id: messages[offset].id, offset });
    } else if (index !== anchor.offset) {
      offset = index;
      setAnchor({ id: anchor.id, offset });
    }
  }
  const firstItemIndex = START_INDEX - offset;

  const scrollToBottom = (behavior: "smooth" | "auto" = "smooth") => {
    virtuoso.current?.scrollToIndex({ index: "LAST", align: "end", behavior });
  };

  const jumpTo = async (id: string) => {
    const current = () => queryClient.getQueryData<MessagesData>(messagesKey(room));
    const indexOf = () => flattenPages(current()).findIndex((message) => message.id === id);

    let index = indexOf();
    let fetched = false;
    for (let attempt = 0; index === -1 && attempt < 30; attempt++) {
      const pages = current()?.pages;
      if (!pages?.[pages.length - 1]?.nextCursor) break;
      await fetchNextPage();
      fetched = true;
      index = indexOf();
    }

    if (index === -1) {
      sileo.info({ title: "That message isn't available anymore" });
      return;
    }

    window.setTimeout(
      () => virtuoso.current?.scrollToIndex({ index, align: "center", behavior: fetched ? "auto" : "smooth" }),
      fetched ? 80 : 0,
    );
    const ui = useRoomUi.getState();
    ui.highlight(id);
    window.setTimeout(() => {
      if (useRoomUi.getState().highlightedId === id) useRoomUi.getState().highlight(null);
    }, 1_800);
  };

  useImperativeHandle(ref, () => ({ scrollToBottom, jumpTo }));

  useEffect(() => {
    if (atBottomRef.current) virtuoso.current?.scrollToIndex({ index: "LAST", align: "end", behavior: "auto" });
  }, [bottomInset]);

  if (isPending) {
    return (
      <div className="min-h-0 flex-1" style={{ paddingTop: topInset }}>
        <ListSkeleton />
      </div>
    );
  }

  if (error && messages.length === 0) {
    return (
      <div className="min-h-0 flex-1">
        <ErrorState message={error.message} onRetry={() => void refetch()} />
      </div>
    );
  }

  const isMine = (message: Message) => {
    if (roomInfo.kind === "saved") return true;
    return !!user && message.sender.id === user.id;
  };

  return (
    <div className="relative min-h-0 flex-1">
      {messages.length === 0 && (
        <div className="pointer-events-none absolute inset-0" style={{ paddingTop: topInset, paddingBottom: bottomInset }}>
          <EmptyState title={title} isDraft={roomInfo.isDraft} />
        </div>
      )}
      <Virtuoso<Message, ListContext>
        ref={virtuoso}
        className="h-full overscroll-contain"
        data={messages}
        context={{
          room,
          title,
          topInset,
          bottomInset,
          loadingOlder: isFetchingNextPage,
          reachedStart: !hasNextPage && messages.length > 0,
        }}
        firstItemIndex={firstItemIndex}
        initialTopMostItemIndex={{ index: Math.max(messages.length - 1, 0), align: "end" }}
        alignToBottom
        computeItemKey={(_, message) => message.id}
        increaseViewportBy={{ top: 800, bottom: 400 }}
        atBottomThreshold={96}
        followOutput={(atBottom) => (atBottom ? "smooth" : false)}
        atBottomStateChange={(atBottom) => {
          atBottomRef.current = atBottom;
          useRoomUi.getState().setAtBottom(atBottom);
        }}
        startReached={() => {
          if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
        }}
        components={{ Header: ListHeader, Footer: ListFooter }}
        itemContent={(index, message) => {
          const position = index - firstItemIndex;
          const previous = messages[position - 1];
          const next = messages[position + 1];
          const showDay = !previous || dayKey(previous.createdAt) !== dayKey(message.createdAt);
          return (
            <MessageRow
              room={room}
              message={message}
              mine={isMine(message)}
              showDay={showDay}
              joinsPrevious={!showDay && joins(previous, message)}
              joinsNext={joins(message, next)}
              coarsePointer={coarsePointer}
              onJump={jumpTo}
            />
          );
        }}
      />
    </div>
  );
}
