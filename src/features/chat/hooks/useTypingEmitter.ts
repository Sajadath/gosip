"use client";

import { useCallback, useRef } from "react";
import type { Activity, Room } from "@/shared/chat";
import { chatApi } from "../api";
import { isDraftRoomId } from "./useMessages";

const THROTTLE_MS = 2_500;

export function useTypingEmitter(room: Room) {
  const lastSent = useRef<{ at: number; activity: Activity }>({ at: 0, activity: "typing" });

  return useCallback(
    (activity: Activity = "typing") => {
      if (isDraftRoomId(room)) return;
      const now = Date.now();
      const last = lastSent.current;
      if (last.activity === activity && now - last.at < THROTTLE_MS) return;
      lastSent.current = { at: now, activity };
      void chatApi.typing(room, activity);
    },
    [room],
  );
}
