"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { sileo } from "sileo";
import type { Room } from "@/shared/chat";
import { useIdentity } from "@/features/identity/store";
import { chatApi } from "../api";
import { upsertMessage } from "../cache";
import { clearAborter, registerAborter, useUploads } from "../stores/uploads";

/** Uploads queued files for the room one at a time. */
export function useUploadProcessor(room: Room) {
  const queryClient = useQueryClient();
  const next = useUploads((state) =>
    state.items.some((item) => item.room === room && item.status === "uploading")
      ? undefined
      : state.items.find((item) => item.room === room && item.status === "queued"),
  );

  useEffect(() => {
    if (!next || started.has(next.id)) return;
    started.add(next.id);
    const { update, remove } = useUploads.getState();
    const { name, clientId } = useIdentity.getState();

    update(next.id, { status: "uploading", progress: 0 });
    const { promise, abort } = chatApi.upload(
      room,
      next.file,
      {
        id: next.id,
        name,
        senderId: clientId,
        text: next.caption,
        replyToId: next.replyTo?.id,
        voice: !!next.voice,
        duration: next.voice?.duration,
        waveform: next.voice?.waveform,
      },
      (progress) => useUploads.getState().update(next.id, { progress }),
    );
    registerAborter(next.id, abort);

    promise
      .then(({ message }) => {
        upsertMessage(queryClient, room, message);
        remove(next.id);
      })
      .catch((error: Error) => {
        if (error.name === "AbortError") return;
        update(next.id, { status: "failed", error: error.message });
        sileo.error({
          title: next.voice ? "Voice message not sent" : "Upload failed",
          description: next.voice ? error.message : `${next.file.name}: ${error.message}`,
        });
      })
      .finally(() => {
        clearAborter(next.id);
        started.delete(next.id);
      });
  }, [next, room, queryClient]);
}

/** Guards against effects firing twice for the same item (React Strict Mode). */
const started = new Set<string>();
