"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, Clock } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import type { ReactNode } from "react";
import { sileo } from "sileo";
import { menuContentClass, menuItemClass, menuSeparatorClass } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import type { RoomInfo } from "@/shared/chat";
import { ApiError, roomsApi } from "../api";
import { patchRoomInCache } from "../cache";
import { useRoomUi } from "../stores/room";

export function MuteMenu({
  room,
  trigger,
  align = "end",
  side = "bottom",
}: {
  room: RoomInfo;
  trigger: ReactNode;
  align?: "start" | "end" | "center";
  side?: "top" | "bottom" | "left" | "right";
}) {
  const queryClient = useQueryClient();
  const muted = Boolean(room.muted);

  const applyMute = async (nextMuted: boolean, durationMinutes?: number | null, label?: string) => {
    const optimisticUntil = !nextMuted
      ? null
      : durationMinutes
        ? new Date(Date.now() + durationMinutes * 60_000).toISOString()
        : "9999-12-31T00:00:00.000Z";

    patchRoomInCache(queryClient, room.id, (r) => ({
      ...r,
      muted: nextMuted,
      mutedUntil: optimisticUntil,
    }));
    const ui = useRoomUi.getState();
    if (ui.roomInfo?.id === room.id) {
      ui.setRoomInfo({ ...ui.roomInfo, muted: nextMuted, mutedUntil: optimisticUntil });
    }

    try {
      const res = await roomsApi.setMute(room.id, nextMuted, durationMinutes ?? null);
      patchRoomInCache(queryClient, room.id, (r) => ({
        ...r,
        muted: res.muted,
        mutedUntil: res.mutedUntil,
      }));
      if (useRoomUi.getState().roomInfo?.id === room.id) {
        useRoomUi.getState().setRoomInfo({
          ...useRoomUi.getState().roomInfo!,
          muted: res.muted,
          mutedUntil: res.mutedUntil,
        });
      }
      sileo.success({
        title: nextMuted ? `Muted "${room.title}"${label ? ` (${label})` : ""}` : `Unmuted "${room.title}"`,
      });
    } catch (err) {
      void queryClient.invalidateQueries({ queryKey: ["rooms"] });
      sileo.error({
        title: "Couldn't update mute setting",
        description: err instanceof ApiError ? err.message : undefined,
      });
    }
  };

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={cn(menuContentClass, "w-52")} align={align} side={side} sideOffset={6} collisionPadding={12}>
          <DropdownMenu.Label className="px-2.5 pb-1 pt-1 text-[11px] font-medium text-subtle">
            {muted ? "Notifications muted" : "Mute notifications"}
          </DropdownMenu.Label>
          {muted ? (
            <DropdownMenu.Item className={menuItemClass} onSelect={() => void applyMute(false)}>
              <Bell aria-hidden="true" /> Unmute chat
            </DropdownMenu.Item>
          ) : (
            <>
              <DropdownMenu.Item className={menuItemClass} onSelect={() => void applyMute(true, 60, "1 hour")}>
                <Clock aria-hidden="true" /> Mute for 1 hour
              </DropdownMenu.Item>
              <DropdownMenu.Item className={menuItemClass} onSelect={() => void applyMute(true, 8 * 60, "8 hours")}>
                <Clock aria-hidden="true" /> Mute for 8 hours
              </DropdownMenu.Item>
              <DropdownMenu.Item className={menuItemClass} onSelect={() => void applyMute(true, 24 * 60, "24 hours")}>
                <Clock aria-hidden="true" /> Mute for 1 day
              </DropdownMenu.Item>
              <DropdownMenu.Separator className={menuSeparatorClass} />
              <DropdownMenu.Item className={menuItemClass} onSelect={() => void applyMute(true, null, "forever")}>
                <BellOff aria-hidden="true" /> Mute forever
              </DropdownMenu.Item>
            </>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
