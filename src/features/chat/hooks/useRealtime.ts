"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { sileo } from "sileo";
import type { Room, ServerEvent } from "@/shared/chat";
import { useAuth } from "@/features/auth/store";
import { useNotifications } from "@/features/notifications/store";
import { streamEngine } from "@/features/stream/engine";
import { useStreamStore } from "@/features/stream/store";
import { roomsApi } from "../api";
import { messagesKey, patchMessage, patchRoomInCache, removeMessage, upsertMessage } from "../cache";
import { useRoomUi } from "../stores/room";
import { useUploads } from "../stores/uploads";
import { selfDeletedRooms } from "../components/DeleteLeaveDialog";
import { isDraftRoomId } from "./useMessages";

/** Subscribes to the authenticated room SSE stream and coordinates read state, presence, typing, and live streams. */
export function useRealtime(room: Room) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id;
  const isDraft = isDraftRoomId(room);

  // Register this room as the active room for GlobalRealtimeBridge & Notifications
  useEffect(() => {
    useNotifications.getState().setActiveRoomId(room);
    return () => {
      if (useNotifications.getState().activeRoomId === room) {
        useNotifications.getState().setActiveRoomId(null);
      }
    };
  }, [room]);

  const atBottom = useRoomUi((state) => state.atBottom);

  // Mark real rooms read on enter, when scrolling back to bottom, & whenever returning to the browser tab
  useEffect(() => {
    if (!userId || isDraft) return;

    const markRead = () => {
      if (document.hidden || !useRoomUi.getState().atBottom) return;
      patchRoomInCache(queryClient, room, (r) => (r.unreadCount ? { ...r, unreadCount: 0 } : r));
      void roomsApi.markRead(room);
    };

    if (atBottom) markRead();
    document.addEventListener("visibilitychange", markRead);
    window.addEventListener("focus", markRead);
    return () => {
      document.removeEventListener("visibilitychange", markRead);
      window.removeEventListener("focus", markRead);
    };
  }, [room, userId, isDraft, atBottom, queryClient]);

  useEffect(() => {
    if (!userId) return;
    if (isDraft) {
      useRoomUi.getState().setConnection("online");
      useStreamStore.getState().setRoom(room);
      return;
    }

    const ui = useRoomUi.getState();
    ui.setConnection("connecting");
    useStreamStore.getState().setRoom(room);

    let hasConnectedBefore = false;
    const source = new EventSource(`/api/chat/${encodeURIComponent(room)}/events`);

    source.onopen = () => {
      useRoomUi.getState().setConnection("online");
      if (hasConnectedBefore) {
        void queryClient.invalidateQueries({ queryKey: messagesKey(room) });
        void queryClient.invalidateQueries({ queryKey: ["rooms"] });
      }
      hasConnectedBefore = true;
    };

    source.onerror = () => useRoomUi.getState().setConnection("reconnecting");

    source.onmessage = (event) => {
      let data: ServerEvent;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }
      const state = useRoomUi.getState();

      switch (data.type) {
        case "ready":
          state.setMembers(data.members);
          state.setRoomInfo(data.room);
          useStreamStore.getState().setPeerId(data.peerId);
          streamEngine.syncRoomStreams(room, data.streams);
          break;
        case "members":
          state.setMembers(data.members);
          break;
        case "streams":
          streamEngine.syncRoomStreams(room, data.streams);
          break;
        case "stream.signal":
          void streamEngine.handleSignal(room, data.streamId, data.fromPeerId, data.signal);
          break;
        case "room.updated":
          state.setRoomInfo({ ...(state.roomInfo ?? data.room), ...data.room });
          break;
        case "room.deleted":
          source.close();
          void streamEngine.leaveOrStop(room);
          if (!selfDeletedRooms.has(room)) {
            sileo.info({ title: "This chat was deleted" });
          }
          void queryClient.invalidateQueries({ queryKey: ["rooms"] });
          router.replace("/chat");
          break;
        case "member.kicked":
          if (data.userId === userId) {
            source.close();
            void streamEngine.leaveOrStop(room);
            sileo.error({
              title: data.banned ? "You were banned from this group" : "You were removed from this group",
              description: data.reason,
            });
            void queryClient.invalidateQueries({ queryKey: ["rooms"] });
            router.replace("/chat");
          }
          break;
        case "room.read":
          state.markMemberRead(data.userId, data.lastReadAt);
          break;
        case "typing":
          if (data.clientId !== userId) state.markTyping(data.clientId, data.name, data.activity ?? "typing");
          break;
        case "message.created": {
          const { message } = data;
          upsertMessage(queryClient, room, message);
          useUploads.getState().remove(message.id);
          if (message.sender.id) state.clearTyping(message.sender.id);
          const mine = message.sender.id === userId;
          if (!mine && !state.atBottom) state.bumpUnread();
          if (!mine && state.atBottom && !document.hidden) {
            void roomsApi.markRead(room);
          }

          // Push Twitch/YouTube-style floating pop-up chat overlay when watching/hosting in fullscreen or chat-hidden mode
          const st = useStreamStore.getState();
          if (
            st.mode !== "idle" &&
            st.popupChatEnabled &&
            !message.stream &&
            (st.layout === "fullscreen" || !st.sideChatOpen)
          ) {
            const snippet =
              message.text ||
              (message.attachment
                ? message.attachment.voice
                  ? "Sent a voice message"
                  : `Shared ${message.attachment.fileName}`
                : "");
            if (snippet) {
              st.pushPopup({
                id: message.id,
                senderName: message.sender.name,
                senderAvatar: message.sender.avatarUrl ?? null,
                text: snippet,
              });
            }
          }
          break;
        }
        case "message.updated":
          upsertMessage(queryClient, room, data.message);
          break;
        case "message.deleted":
          removeMessage(queryClient, room, data.id);
          break;
        case "message.reactions": {
          const reactions = data.reactions.length > 0 ? data.reactions : undefined;
          patchMessage(queryClient, room, data.id, (message) => ({ ...message, reactions }));
          break;
        }
      }
    };

    const prune = window.setInterval(() => {
      useRoomUi.getState().pruneTyping();
      useStreamStore.getState().prunePopups();
    }, 1_000);

    return () => {
      source.close();
      window.clearInterval(prune);
      void streamEngine.leaveOrStop(room);
      useStreamStore.getState().setPeerId(null);
      useStreamStore.getState().setStreams([]);
    };
  }, [room, userId, isDraft, queryClient, router]);
}
