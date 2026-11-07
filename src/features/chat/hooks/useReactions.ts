"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { sileo } from "sileo";
import type { Message, Reaction, ReactionUser, Room } from "@/shared/chat";
import { useIdentity } from "@/features/identity/store";
import { chatApi } from "../api";
import { findMessage, patchMessage } from "../cache";
import { useEmojiPrefs } from "../stores/emoji";

export function toggled(reactions: Reaction[] | undefined, emoji: string, user: ReactionUser): Reaction[] | undefined {
  const list = reactions ?? [];
  const existing = list.find((reaction) => reaction.emoji === emoji);
  let next: Reaction[];
  if (!existing) {
    next = [...list, { emoji, users: [user] }];
  } else if (existing.users.some((entry) => entry.id === user.id)) {
    next = list
      .map((reaction) =>
        reaction.emoji === emoji ? { ...reaction, users: reaction.users.filter((entry) => entry.id !== user.id) } : reaction,
      )
      .filter((reaction) => reaction.users.length > 0);
  } else {
    next = list.map((reaction) => (reaction.emoji === emoji ? { ...reaction, users: [...reaction.users, user] } : reaction));
  }
  return next.length > 0 ? next : undefined;
}

export function hasReacted(message: Message, emoji: string, clientId: string) {
  return !!message.reactions?.some((reaction) => reaction.emoji === emoji && reaction.users.some((user) => user.id === clientId));
}

export function useToggleReaction(room: Room) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: ({ messageId, emoji }: { messageId: string; emoji: string }) => {
      const { clientId, name } = useIdentity.getState();
      return chatApi.react(room, messageId, { emoji, clientId, name });
    },
    onMutate: ({ messageId, emoji }) => {
      const { clientId, name } = useIdentity.getState();
      const before = findMessage(queryClient, room, messageId)?.reactions;
      patchMessage(queryClient, room, messageId, (message) => ({
        ...message,
        reactions: toggled(message.reactions, emoji, { id: clientId, name }),
      }));
      return { before };
    },
    onSuccess: ({ reactions }, { messageId }) => {
      patchMessage(queryClient, room, messageId, (message) => ({
        ...message,
        reactions: reactions.length > 0 ? reactions : undefined,
      }));
    },
    onError: (error, { messageId }, context) => {
      patchMessage(queryClient, room, messageId, (message) => ({ ...message, reactions: context?.before }));
      sileo.error({ title: "Reaction failed", description: error.message });
    },
  });

  return (message: Message, emoji: string) => {
    if (message.status) return;
    useEmojiPrefs.getState().use(emoji);
    mutation.mutate({ messageId: message.id, emoji });
  };
}
