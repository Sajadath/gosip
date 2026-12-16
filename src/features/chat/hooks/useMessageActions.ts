"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { sileo } from "sileo";
import type { AuthUser, Message, ReplyPreview, Room } from "@/shared/chat";
import { createId } from "@/shared/id";
import { AUTH_QUERY_KEY } from "@/features/auth/store";
import { chatApi } from "../api";
import { messagesKey, patchMessage, removeMessage, upsertMessage, type MessagesData } from "../cache";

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

  return useMutation({
    mutationFn: ({ id, text, replyTo }: SendVariables) =>
      chatApi.send(room, { id, text, replyToId: replyTo?.id }),
    onMutate: (variables) => {
      const user = queryClient.getQueryData<{ user: AuthUser | null }>(AUTH_QUERY_KEY)?.user;
      upsertMessage(queryClient, room, optimistic(variables, user, "sending"));
    },
    onSuccess: ({ message }) => {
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
