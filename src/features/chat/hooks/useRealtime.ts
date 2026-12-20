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

function textMentionsUser(text: string, username: string | undefined): boolean {
  if (!text || !username) return false;
  const escaped = username.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|\\s)@${escaped}(?=\\b|\\s|$)`, "i").test(text);
}

/** Subscribes to the authenticated room SSE stream and coordinates read state, presence, typing, mentions, and live streams. */
export function useRealtime(room: Room) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id;
  const myUsername = user?.username;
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
  const listPositioned = useRoomUi((state) => state.listPositioned);

  // Only mark the room as read once the message list has positioned AND the user actually reached the bottom while visible.
  useEffect(() => {
    if (!userId || isDraft || !listPositioned) return;

    const markReadIfSeen = () => {
      const ui = useRoomUi.getState();
      if (document.hidden || !ui.listPositioned || !ui.atBottom) return;
      if (ui.unread > 0) ui.setUnread(0);
      patchRoomInCache(queryClient, room, (r) =>
        r.unreadCount ? { ...r, unreadCount: 0 } : r,
      );
      void roomsApi.markRead(room);
    };

    let timer: number | null = null;
    if (atBottom) {
      // Brief settle delay when entering with short unread messages so user sees unread state before syncing
      timer = window.setTimeout(markReadIfSeen, 350);
    }

    document.addEventListener("visibilitychange", markReadIfSeen);
    window.addEventListener("focus", markReadIfSeen);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", markReadIfSeen);
      window.removeEventListener("focus", markReadIfSeen);
    };
  }, [room, userId, isDraft, atBottom, listPositioned, queryClient]);

  useEffect(() => {
    if (!userId) return;
    if (isDraft) {
      useRoomUi.getState().setConnection("online");
      useRoomUi.getState().setListPositioned(true);
      useStreamStore.getState().setRoom(room);
      return;
    }

    const ui = useRoomUi.getState();
    ui.setConnection(navigator.onLine ? "online" : "reconnecting");
    useStreamStore.getState().setRoom(room);

    let hasConnectedBefore = false;
    let errorCount = 0;
    let disposed = false;

    const reportDisconnect = () => {
      if (!disposed && useRoomUi.getState().roomInfo?.id === room) {
        useRoomUi.getState().setConnection("reconnecting");
      }
    };

    const handleOffline = () => reportDisconnect();
    const handleOnline = () => {
      if (!disposed && useRoomUi.getState().roomInfo?.id === room) {
        errorCount = 0;
      }
    };
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    // Only flag a stalled initial handshake after a generous grace period so fast room switching never flashes Reconnecting.
    let warning = window.setTimeout(reportDisconnect, 7_000);
    const source = new EventSource(`/api/chat/${encodeURIComponent(room)}/events`);

    source.onopen = () => {
      if (disposed) return;
      errorCount = 0;
      window.clearTimeout(warning);
      useRoomUi.getState().setConnection("online");
      if (hasConnectedBefore) {
        void queryClient.invalidateQueries({ queryKey: messagesKey(room) });
        void queryClient.invalidateQueries({ queryKey: ["rooms"] });
      }
      hasConnectedBefore = true;
    };

    source.onerror = () => {
      if (disposed) return;
      errorCount += 1;
      window.clearTimeout(warning);
      if (!navigator.onLine) {
        reportDisconnect();
        return;
      }
      // During initial room switch handoff, ignore a single transient abort/retry and allow clean recovery.
      if (!hasConnectedBefore && errorCount < 2) {
        warning = window.setTimeout(reportDisconnect, 5_000);
        return;
      }
      warning = window.setTimeout(reportDisconnect, 1_800);
    };

    source.onmessage = (event) => {
      if(disposed)return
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
          // Merge any unread mentions reported by server on connect
          if (data.room.unreadMentionIds?.length) {
            for (const mid of data.room.unreadMentionIds) state.addMention(mid);
          }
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

          if (!mine) {
            if (!state.atBottom || !state.listPositioned) {
              state.bumpUnread();
            } else if (!document.hidden) {
              void roomsApi.markRead(room);
            }

            // Track live @mention until the user genuinely sees the message on screen
            const roomKind = state.roomInfo?.kind;
            if ((roomKind === "group" || roomKind === "lounge") && textMentionsUser(message.text, myUsername)) {
              state.addMention(message.id);
            }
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
          state.markMentionSeen(data.id);
          state.removeFromSelection([data.id]);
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
      disposed = true;
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      window.clearTimeout(warning);
      source.onopen = source.onerror = source.onmessage = null;
      source.close();
      window.clearInterval(prune);
      void streamEngine.leaveOrStop(room);
      useStreamStore.getState().setPeerId(null);
      useStreamStore.getState().setStreams([]);
    };
  }, [room, userId, myUsername, isDraft, queryClient, router]);
}
