"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { sileo } from "sileo";
import { useAuth } from "@/features/auth/store";
import { roomsApi } from "@/features/chat/api";
import {
  ROOMS_QUERY_KEY,
  messagesKey,
  patchRoomInCache,
  patchUserPresenceInRoomsCache,
  removeMessage,
  removeRoomFromCache,
  seedRoomMessages,
  upsertMessage,
  upsertRoomInCache,
} from "@/features/chat/cache";
import { useRoomUi } from "@/features/chat/stores/room";
import type { Message, RoomInfo, UserServerEvent } from "@/shared/chat";
import { playNotificationChime } from "./sound";
import { useNotifications } from "./store";

function formatNotificationBody(message: Message): string {
  if (message.text) return message.text;
  if (message.stream) return `Started a live stream: ${message.stream.title}`;
  if (message.attachment) {
    if (message.attachment.voice) return "Sent a voice message";
    if (message.attachment.kind === "image") return "Sent a photo";
    if (message.attachment.kind === "video") return "Sent a video";
    if (message.attachment.kind === "audio") return `Sent audio: ${message.attachment.fileName}`;
    return `Sent a file: ${message.attachment.fileName}`;
  }
  return "New message";
}

function showDesktopNotification(room: RoomInfo, message: Message, body: string, onClick: () => void) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const title =
    room.kind === "dm" ? message.sender.name : `${message.sender.name} · ${room.title}`;
  try {
    const n = new Notification(title, {
      body: body.slice(0, 140),
      icon: room.avatarUrl || message.sender.avatarUrl || "/icon-192x192.png",
      tag: `gosip-room-${room.id}`,
      silent: true, // We handle our own sound chime so it never double-chimes
    });
    n.onclick = () => {
      window.focus();
      n.close();
      onClick();
    };
  } catch {
    // Some mobile browsers require ServiceWorkerRegistration.showNotification
  }
}

/**
 * Mounted once at app root. Keeps a single persistent User SSE stream alive across navigation
 * so incoming PMs, group messages, new rooms, presence, mutes & notifications arrive LIVE without reloads.
 */
export function GlobalRealtimeBridge() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id;
  const myUsername = user?.username;
  const baseTitleRef = useRef<string | null>(null);

  useEffect(() => {
    useNotifications.getState().hydratePrefs();
  }, []);

  // Keep ["rooms"] query subscribed so total unmuted unread badge stays synced in document.title
  const roomsQuery = useQuery({
    queryKey: ROOMS_QUERY_KEY,
    queryFn: () => roomsApi.list(),
    enabled: !!userId,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (typeof document === "undefined") return;
    const rooms = roomsQuery.data?.rooms ?? [];
    const totalUnmutedUnread = rooms.reduce(
      (sum, room) => sum + (room.muted ? 0 : (room.unreadCount ?? 0)),
      0,
    );

    const currentTitle = document.title;
    const cleaned = currentTitle.replace(/^\(\d+\+?\)\s+/, "");
    if (!baseTitleRef.current || cleaned !== baseTitleRef.current) {
      baseTitleRef.current = cleaned || "Gosip";
    }

    if (totalUnmutedUnread > 0) {
      const badge = totalUnmutedUnread > 99 ? "99+" : String(totalUnmutedUnread);
      document.title = `(${badge}) ${baseTitleRef.current}`;
    } else if (currentTitle !== baseTitleRef.current) {
      document.title = baseTitleRef.current;
    }
  }, [roomsQuery.data]);

  useEffect(() => {
    if (!userId) return;

    let closed = false;
    let hasOpenedBefore = false;
    let source: EventSource | null = null;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (closed) return;
      if (source) {
        source.close();
        source = null;
      }

      const es = new EventSource("/api/events");
      source = es;

      es.onopen = () => {
        if (hasOpenedBefore) {
          void queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY });
        }
        hasOpenedBefore = true;
      };

      es.onerror = () => {
        // Reconnect explicitly if browser marks stream CLOSED (common on mobile resume / proxy drops)
        if (es.readyState === EventSource.CLOSED && !closed && reconnectTimer === null) {
          reconnectTimer = window.setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, 2_000);
        }
      };

      es.onmessage = (event) => {
        let data: UserServerEvent;
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }

        const notif = useNotifications.getState();
        const activeRoomId = notif.activeRoomId;
        const roomUi = useRoomUi.getState();

        switch (data.type) {
          case "user.ready":
            break;

          case "inbox.message.created": {
            const { roomId, room, message } = data;
            const isMine = message.sender.id === userId;
            const isViewingThisRoom = activeRoomId === roomId && !document.hidden;

            const isViewingAtBottom = isViewingThisRoom && roomUi.atBottom && roomUi.listPositioned;

            // 1. Update rooms list cache immediately (live sidebar preview, order, unread badge, new DMs!)
            upsertRoomInCache(queryClient, {
              ...room,
              unreadCount: isViewingAtBottom ? 0 : room.unreadCount,
              unreadMentionIds: isViewingAtBottom ? [] : room.unreadMentionIds,
            });

            // 2. If this room's messages cache is warm, fold the message straight in for zero-latency switching
            if (queryClient.getQueryData(messagesKey(roomId))) {
              upsertMessage(queryClient, roomId, message);
            }

            // 3. If user is currently on a draft DM page with this exact peer, promote seamlessly to the real room!
            if (
              room.kind === "dm" &&
              activeRoomId &&
              activeRoomId.startsWith("draft_dm_") &&
              room.peer?.id &&
              activeRoomId === `draft_dm_${room.peer.id}`
            ) {
              seedRoomMessages(queryClient, roomId, message);
              router.replace(room.href);
              return;
            }

            // 4. Mark read on server ONLY if actively viewing this room at bottom after positioning
            if (isViewingAtBottom && !isMine) {
              void roomsApi.markRead(roomId);
            }

            // 5. Trigger Notification System when message is from someone else and room isn't muted
            if (!isMine && !room.muted && (!isViewingThisRoom || document.hidden)) {
              const rawBody = formatNotificationBody(message);
              const mentionedMe =
                !!myUsername &&
                room.kind !== "dm" &&
                new RegExp(`(?:^|\\s)@${myUsername.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\b|\\s|$)`, "i").test(
                  message.text,
                );
              const body = mentionedMe ? `Mentioned you: ${rawBody}` : rawBody;

              if (notif.soundEnabled) playNotificationChime();

              if (!document.hidden && notif.bannersEnabled) {
                notif.pushBanner({
                  id: message.id,
                  roomId,
                  roomHref: room.href,
                  roomTitle: room.title,
                  roomKind: room.kind,
                  senderName: message.sender.name,
                  avatarUrl:
                    room.kind === "dm"
                      ? (message.sender.avatarUrl ?? room.avatarUrl ?? null)
                      : (room.avatarUrl ?? message.sender.avatarUrl ?? null),
                  body,
                  createdAt: message.createdAt,
                });
              }

              if (document.hidden && notif.desktopEnabled && !localStorage.getItem("gosip-push-enabled")) {
                showDesktopNotification(room, message, body, () => {
                  router.push(room.href);
                });
              }
            }
            break;
          }

          case "inbox.message.updated": {
            if (data.room) upsertRoomInCache(queryClient, data.room);
            if (queryClient.getQueryData(messagesKey(data.roomId))) {
              upsertMessage(queryClient, data.roomId, data.message);
            }
            break;
          }

          case "inbox.message.deleted": {
            if (data.lastMessage !== undefined) {
              patchRoomInCache(queryClient, data.roomId, (r) => ({
                ...r,
                lastMessage: data.lastMessage,
              }));
            }
            if (queryClient.getQueryData(messagesKey(data.roomId))) {
              removeMessage(queryClient, data.roomId, data.messageId);
            }
            break;
          }

          case "inbox.room.upsert": {
            upsertRoomInCache(queryClient, data.room);
            if (roomUi.roomInfo?.id === data.room.id) {
              roomUi.setRoomInfo({ ...roomUi.roomInfo, ...data.room });
            }
            // Notify live when added to a brand-new group so it pops into view even on mobile
            if (data.isNew && data.room.kind === "group" && activeRoomId !== data.room.id) {
              const actor = data.addedBy || "Someone";
              if (notif.soundEnabled) playNotificationChime();
              if (!document.hidden && notif.bannersEnabled) {
                notif.pushBanner({
                  id: `added-${data.room.id}-${Date.now()}`,
                  roomId: data.room.id,
                  roomHref: data.room.href,
                  roomTitle: data.room.title,
                  roomKind: data.room.kind,
                  senderName: actor,
                  avatarUrl: data.room.avatarUrl ?? null,
                  body: `${actor} added you to "${data.room.title}"`,
                  createdAt: new Date().toISOString(),
                });
              }
            }
            break;
          }

          case "inbox.room.deleted": {
            removeRoomFromCache(queryClient, data.roomId);
            notif.clearRoomBanners(data.roomId);
            if (activeRoomId === data.roomId) {
              router.replace("/chat");
            }
            break;
          }

          case "inbox.room.removed": {
            removeRoomFromCache(queryClient, data.roomId);
            notif.clearRoomBanners(data.roomId);
            if (activeRoomId !== data.roomId) {
              sileo.warning({
                title: data.banned
                  ? `Banned from ${data.roomTitle || "group"}`
                  : `Removed from ${data.roomTitle || "group"}`,
                description: data.reason,
              });
            } else {
              router.replace("/chat");
            }
            break;
          }

          case "inbox.room.read": {
            patchRoomInCache(queryClient, data.roomId, (r) => ({
              ...r,
              unreadCount: 0,
              unreadMentionIds: [],
              myLastReadAt: data.lastReadAt,
            }));
            break;
          }

          case "inbox.room.muted": {
            patchRoomInCache(queryClient, data.roomId, (r) => ({
              ...r,
              muted: data.muted,
              mutedUntil: data.mutedUntil,
            }));
            if (roomUi.roomInfo?.id === data.roomId) {
              roomUi.setRoomInfo({
                ...roomUi.roomInfo,
                muted: data.muted,
                mutedUntil: data.mutedUntil,
              });
            }
            break;
          }

          case "inbox.presence": {
            patchUserPresenceInRoomsCache(queryClient, data.userId, data.online, data.lastSeenAt);
            if (roomUi.roomInfo?.kind === "dm" && roomUi.roomInfo.peer?.id === data.userId) {
              roomUi.setRoomInfo({
                ...roomUi.roomInfo,
                peer: { ...roomUi.roomInfo.peer, online: data.online, lastSeenAt: data.lastSeenAt },
              });
            }
            break;
          }
        }
      };
    };

    connect();

    const onResume = () => {
      if (document.hidden) return;
      void queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY });
      if (!source || source.readyState === EventSource.CLOSED) {
        connect();
      }
    };

    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("online", onResume);

    return () => {
      closed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      source?.close();
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("online", onResume);
    };
  }, [userId, myUsername, queryClient, router]);

  return null;
}
