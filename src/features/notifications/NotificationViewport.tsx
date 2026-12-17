"use client";

import { useQueryClient } from "@tanstack/react-query";
import { BellOff, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { sileo } from "sileo";
import { EmojiText } from "@/components/ui/AppleEmoji";
import { Avatar } from "@/components/ui/Avatar";
import { roomsApi } from "@/features/chat/api";
import { patchRoomInCache } from "@/features/chat/cache";
import { SPRING_PANEL } from "@/lib/motion";
import { useNotifications } from "./store";

export function NotificationViewport() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const banners = useNotifications((state) => state.banners);
  const dismiss = useNotifications((state) => state.dismissBanner);

  const muteRoom = async (roomId: string, roomTitle: string, bannerId: string) => {
    dismiss(bannerId);
    patchRoomInCache(queryClient, roomId, (r) => ({ ...r, muted: true }));
    try {
      await roomsApi.setMute(roomId, true, null);
      sileo.info({ title: `Muted "${roomTitle}"` });
    } catch {
      // ignore
    }
  };

  return (
    <div
      aria-live="polite"
      aria-label="Message notifications"
      className="pointer-events-none fixed inset-x-3 top-[max(env(safe-area-inset-top),0.75rem)] z-[250] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-4 sm:top-4 sm:w-[356px] sm:items-end"
    >
      <AnimatePresence initial={false}>
        {banners.map((item) => (
          <motion.div
            key={item.id}
            layout
            initial={{ opacity: 0, y: -18, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -14, scale: 0.95 }}
            transition={SPRING_PANEL}
            className="tg-menu pointer-events-auto flex w-full max-w-[356px] items-center gap-3 rounded-[20px] p-2.5 pr-2"
          >
            <button
              type="button"
              onClick={() => {
                dismiss(item.id);
                router.push(item.roomHref);
              }}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              <Avatar name={item.roomKind === "dm" ? item.senderName : item.roomTitle} src={item.avatarUrl} className="size-10 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-[13.5px] font-semibold text-ink" dir="auto">
                    {item.roomKind === "dm" ? item.senderName : item.roomTitle}
                  </span>
                  {item.roomKind !== "dm" && (
                    <span className="shrink-0 truncate text-[11px] font-medium text-accent-text">
                      · {item.senderName}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block truncate text-xs text-muted" dir="auto">
                  <EmojiText text={item.body} emojiSize={15} />
                </span>
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                title={`Mute ${item.roomTitle}`}
                aria-label={`Mute ${item.roomTitle}`}
                onClick={() => void muteRoom(item.roomId, item.roomTitle, item.id)}
                className="flex size-7 items-center justify-center rounded-full text-subtle transition-colors hover:bg-raised hover:text-ink"
              >
                <BellOff className="size-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(item.id)}
                className="flex size-7 items-center justify-center rounded-full text-subtle transition-colors hover:bg-raised hover:text-ink"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
