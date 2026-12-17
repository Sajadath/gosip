"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { sileo } from "sileo";
import type { AuthUser, Message, ReplyPreview, Room, RoomInfo } from "@/shared/chat";
import { createId } from "@/shared/id";
import { AUTH_QUERY_KEY } from "@/features/auth/store";
import { chatApi, roomsApi } from "../api";
import {
  messagesKey,
  patchMessage,
  removeMessage,
  seedRoomMessages,
  upsertMessage,
  upsertRoomInCache,
  type MessagesData,
} from "../cache";
import { useRoomUi } from "../stores/room";
import { isDraftRoomId } from "./useMessages";

export function toReplyPreview(message: Message | undefined): ReplyPreview | undefined {
  if (!message) return undefined;
  return {
    id: message.id,
    name: message.sender.name,
    text: message.text || undefined,
    attachment: message.attachment
      ? {
          kind: message.attachment.kind,
          url: message.attachment.url,
          fileName: message.attachment.fileName,
          voice: message.attachment.voice,
        }
      : undefined,
  };
}

interface SendVariables {
  id: string;
  text: string;
  replyTo?: ReplyPreview;
}

function optimistic(
  { id, text, replyTo }: SendVariables,
  user: AuthUser | null | undefined,
  status: Message["status"],
): Message {
  return {
    id,
    text,
    sender: {
      id: user?.id,
      username: user?.username,
      name: user?.displayName ?? "You",
      avatarUrl: user?.avatarUrl ?? null,
    },
    createdAt: new Date().toISOString(),
    replyTo,
    status,
  };
}

export function useSendMessage(room: Room) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const isDraft = isDraftRoomId(room);

  return useMutation({
    mutationFn: async ({ id, text, replyTo }: SendVariables): Promise<{ message: Message; createdRoom?: RoomInfo }> => {
      if (isDraft) {
        const targetUserId = useRoomUi.getState().roomInfo?.draftPeerId ?? room.replace(/^draft_dm_/, "");
        const res = await roomsApi.dm({ userId: targetUserId, initialMessage: { id, text } });
        if (!res.message) throw new Error("Failed to send initial message");
        return { message: res.message, createdRoom: res.room };
      }
      const res = await chatApi.send(room, { id, text, replyToId: replyTo?.id });
      return { message: res.message };
    },
    onMutate: (variables) => {
      const user = queryClient.getQueryData<{ user: AuthUser | null }>(AUTH_QUERY_KEY)?.user;
      const opt = optimistic(variables, user, "sending");
      if (isDraft) {
        seedRoomMessages(queryClient, room, opt);
      } else {
        upsertMessage(queryClient, room, opt);
      }
    },
    onSuccess: ({ message, createdRoom }) => {
      if (createdRoom) {
        seedRoomMessages(queryClient, createdRoom.id, message);
        upsertRoomInCache(queryClient, {
          ...createdRoom,
          lastMessage: {
            id: message.id,
            text: message.text,
            senderName: message.sender.name,
            createdAt: message.createdAt,
          },
          unreadCount: 0,
        });
        router.replace(createdRoom.href);
        return;
      }
      upsertMessage(queryClient, room, message);
      void queryClient.invalidateQueries({ queryKey: ["rooms"] });
    },
    onError: (error, variables) => {
      const user = queryClient.getQueryData<{ user: AuthUser | null }>(AUTH_QUERY_KEY)?.user;
      upsertMessage(queryClient, room, optimistic(variables, user, "failed"));
      sileo.error({ title: "Message not sent", description: error.message || "Tap the message to try again." });
    },
  });
}

export function useSend(room: Room) {
  const mutation = useSendMessage(room);
  return (variables: Omit<SendVariables, "id"> & { id?: string }) =>
    mutation.mutate({ ...variables, id: variables.id ?? createId() });
}

export function useEditMessage(room: Room) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) => chatApi.edit(room, id, text),
    onMutate: async ({ id, text }) => {
      await queryClient.cancelQueries({ queryKey: messagesKey(room) });
      const snapshot = queryClient.getQueryData<MessagesData>(messagesKey(room));
      patchMessage(queryClient, room, id, (m) => ({
        ...m,
        text,
        editedAt: new Date().toISOString(),
      }));
      return { snapshot };
    },
    onSuccess: ({ message }) => {
      upsertMessage(queryClient, room, message);
      void queryClient.invalidateQueries({ queryKey: ["rooms"] });
    },
    onError: (error, _vars, context) => {
      if (context?.snapshot) queryClient.setQueryData(messagesKey(room), context.snapshot);
      sileo.error({ title: "Couldn't edit message", description: error.message });
    },
  });
}

export function useDeleteMessage(room: Room) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (message: Message) => chatApi.remove(room, message.id),
    onMutate: async (message) => {
      await queryClient.cancelQueries({ queryKey: messagesKey(room) });
      const snapshot = queryClient.getQueryData<MessagesData>(messagesKey(room));
      removeMessage(queryClient, room, message.id);
      return { snapshot };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["rooms"] });
    },
    onError: (error, _message, context) => {
      if (context?.snapshot) queryClient.setQueryData(messagesKey(room), context.snapshot);
      sileo.error({ title: "Couldn't delete that message", description: error.message });
    },
  });
}
