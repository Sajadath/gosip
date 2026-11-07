"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { sileo } from "sileo";
import type { Message, ReplyPreview, Room } from "@/shared/chat";
import { createId } from "@/shared/id";
import { useIdentity } from "@/features/identity/store";
import { chatApi } from "../api";
import { messagesKey, removeMessage, upsertMessage, type MessagesData } from "../cache";

export function toReplyPreview(message: Message | undefined): ReplyPreview | undefined {
  if (!message) return undefined;
  return {
    id: message.id,
    name: message.sender.name,
    text: message.text || undefined,
    attachment: message.attachment
      ? { kind: message.attachment.kind, url: message.attachment.url, fileName: message.attachment.fileName }
      : undefined,
  };
}

interface SendVariables {
  id: string;
  text: string;
  replyTo?: ReplyPreview;
}

function optimistic({ id, text, replyTo }: SendVariables, status: Message["status"]): Message {
  const { name, clientId } = useIdentity.getState();
  return { id, text, sender: { name, id: clientId }, createdAt: new Date().toISOString(), replyTo, status };
}

export function useSendMessage(room: Room) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, text, replyTo }: SendVariables) => {
      const { name, clientId } = useIdentity.getState();
      return chatApi.send(room, { id, text, name, senderId: clientId, replyToId: replyTo?.id });
    },
    onMutate: (variables) => upsertMessage(queryClient, room, optimistic(variables, "sending")),
    onSuccess: ({ message }) => upsertMessage(queryClient, room, message),
    onError: (error, variables) => {
      upsertMessage(queryClient, room, optimistic(variables, "failed"));
      sileo.error({ title: "Message not sent", description: error.message || "Tap the message to try again." });
    },
  });
}

export function useSend(room: Room) {
  const mutation = useSendMessage(room);
  return (variables: Omit<SendVariables, "id"> & { id?: string }) =>
    mutation.mutate({ ...variables, id: variables.id ?? createId() });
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
    onError: (error, _message, context) => {
      if (context?.snapshot) queryClient.setQueryData(messagesKey(room), context.snapshot);
      sileo.error({ title: "Couldn't delete that message", description: error.message });
    },
  });
}
