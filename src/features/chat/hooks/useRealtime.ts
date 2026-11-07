"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { Room, ServerEvent } from "@/shared/chat";
import { useIdentity } from "@/features/identity/store";
import { messagesKey, patchMessage, removeMessage, upsertMessage } from "../cache";
import { useRoomUi } from "../stores/room";
import { useUploads } from "../stores/uploads";

/** Subscribes to the room's SSE stream and folds events into the query cache. */
export function useRealtime(room: Room) {
  const queryClient = useQueryClient();
  const clientId = useIdentity((state) => state.clientId);
  const name = useIdentity((state) => state.name);

  useEffect(() => {
    if (!name) return;
    const ui = useRoomUi.getState();
    ui.setConnection("connecting");

    let hasConnectedBefore = false;
    const params = new URLSearchParams({ clientId, name });
    const source = new EventSource(`/api/chat/${room}/events?${params}`);

    source.onopen = () => {
      useRoomUi.getState().setConnection("online");
      // Catch up on anything missed while disconnected.
      if (hasConnectedBefore) void queryClient.invalidateQueries({ queryKey: messagesKey(room) });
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
        case "members":
          state.setMembers(data.members);
          break;
        case "typing":
          if (data.clientId !== clientId) state.markTyping(data.clientId, data.name, data.activity ?? "typing");
          break;
        case "message.created": {
          const { message } = data;
          upsertMessage(queryClient, room, message);
          useUploads.getState().remove(message.id);
          if (message.sender.id) state.clearTyping(message.sender.id);
          const mine = message.sender.id === clientId;
          if (!mine && !state.atBottom) state.bumpUnread();
          if (!mine && document.hidden) notifyHidden();
          break;
        }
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

    const prune = window.setInterval(() => useRoomUi.getState().pruneTyping(), 1_000);

    return () => {
      source.close();
      window.clearInterval(prune);
    };
  }, [room, clientId, name, queryClient]);

  useEffect(() => {
    useRoomUi.getState().reset();
    return () => useRoomUi.getState().reset();
  }, [room]);

  useEffect(() => {
    const clear = () => {
      if (document.hidden || baseTitle === undefined) return;
      document.title = baseTitle;
      baseTitle = undefined;
      hiddenCount = 0;
    };
    document.addEventListener("visibilitychange", clear);
    return () => document.removeEventListener("visibilitychange", clear);
  }, []);
}

let hiddenCount = 0;
let baseTitle: string | undefined;

function notifyHidden() {
  baseTitle ??= document.title;
  hiddenCount += 1;
  document.title = `(${hiddenCount}) ${baseTitle}`;
}
