"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { sileo } from "sileo";
import type { Room } from "@/shared/chat";
import { chatApi, roomsApi } from "../api";
import { seedRoomMessages, upsertMessage, upsertRoomInCache } from "../cache";
import { useRoomUi } from "../stores/room";
import { clearAborter, registerAborter, useUploads } from "../stores/uploads";
import { isDraftRoomId } from "./useMessages";

/** Uploads queued files for the room one at a time with real byte/speed progress. Supports lazy draft DM creation on first upload! */
export function useUploadProcessor(room: Room) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const next = useUploads((state) =>
    state.items.some((item) => item.room === room && item.status === "uploading")
      ? undefined
      : state.items.find((item) => item.room === room && item.status === "queued"),
  );

  useEffect(() => {
    if (!next || started.has(next.id)) return;
    started.add(next.id);
    const { update, remove } = useUploads.getState();

    update(next.id, { status: "uploading", progress: 0, loadedBytes: 0, totalBytes: next.file.size, speedBps: 0 });
    const fields = {
      id: next.id,
      text: next.caption,
      replyToId: next.replyTo?.id,
      voice: !!next.voice,
      duration: next.voice?.duration,
      waveform: next.voice?.waveform,
    };
    const onProgress = ({ fraction, loaded, total, speedBps }: { fraction: number; loaded: number; total: number; speedBps: number }) =>
      useUploads.getState().update(next.id, {
        progress: fraction,
        loadedBytes: loaded,
        totalBytes: total,
        speedBps,
      });

    if (isDraftRoomId(room)) {
      const targetUserId = useRoomUi.getState().roomInfo?.draftPeerId ?? room.replace(/^draft_dm_/, "");
      const { promise, abort } = roomsApi.uploadFirstDm(targetUserId, next.file, fields, onProgress);
      registerAborter(next.id, abort);

      promise
        .then(({ room: createdRoom, message }) => {
          seedRoomMessages(queryClient, createdRoom.id, message);
          upsertRoomInCache(queryClient, { ...createdRoom, unreadCount: 0 });
          remove(next.id);
          // Reassign any remaining queued uploads for this draft room to the real room id
          useUploads.setState((state) => ({
            items: state.items.map((item) => (item.room === room ? { ...item, room: createdRoom.id } : item)),
          }));
          router.replace(createdRoom.href);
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
      return;
    }

    const { promise, abort } = chatApi.upload(room, next.file, fields, onProgress);
    registerAborter(next.id, abort);

    promise
      .then(({ message }) => {
        upsertMessage(queryClient, room, message);
        remove(next.id);
        void queryClient.invalidateQueries({ queryKey: ["rooms"] });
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
  }, [next, room, queryClient, router]);
}

const started = new Set<string>();
