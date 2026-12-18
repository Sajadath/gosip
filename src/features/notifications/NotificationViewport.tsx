"use client";

import { useQueryClient } from "@tanstack/react-query";
import { BellOff, ChevronDown, ChevronUp, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { sileo } from "sileo";
import { EmojiText } from "@/components/ui/AppleEmoji";
import { Avatar } from "@/components/ui/Avatar";
import { roomsApi } from "@/features/chat/api";
import { patchRoomInCache } from "@/features/chat/cache";
import { cn } from "@/lib/cn";
import { SPRING_PANEL, SPRING_SNAPPY } from "@/lib/motion";
import { useNotifications, type IncomingNotification } from "./store";

const CARD_HEIGHT = 64;
const CARD_GAP = 8;
const STACK_OFFSET = 10;

function NotificationCard({
  item,
  interactive,
  onOpen,
  onMute,
  onDismiss,
}: {
  item: IncomingNotification;
  interactive: boolean;
  onOpen: () => void;
  onMute: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      className={cn(
        "tg-menu flex h-[64px] w-full items-center gap-3 rounded-[20px] px-2.5 pr-2 shadow-lg",
        interactive ? "pointer-events-auto" : "pointer-events-none",
      )}
    >
      <button
        type="button"
        tabIndex={interactive ? 0 : -1}
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <Avatar
          name={item.roomKind === "dm" ? item.senderName : item.roomTitle}
          src={item.avatarUrl}
          className="size-10 shrink-0"
        />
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
          tabIndex={interactive ? 0 : -1}
          title={`Mute ${item.roomTitle}`}
          aria-label={`Mute ${item.roomTitle}`}
          onClick={onMute}
          className="flex size-7 items-center justify-center rounded-full text-subtle transition-colors hover:bg-raised hover:text-ink"
        >
          <BellOff className="size-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          tabIndex={interactive ? 0 : -1}
          aria-label="Dismiss notification"
          onClick={onDismiss}
          className="flex size-7 items-center justify-center rounded-full text-subtle transition-colors hover:bg-raised hover:text-ink"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function NotificationViewport() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const banners = useNotifications((state) => state.banners);
  const dismiss = useNotifications((state) => state.dismissBanner);
  const dismissAll = useNotifications((state) => state.dismissAllBanners);
  const setPaused = useNotifications((state) => state.setPaused);

  const [hovered, setHovered] = useState(false);
  const [tapExpanded, setTapExpanded] = useState(false);

  const hasStack = banners.length > 2;
  const expanded = banners.length > 0 && (hovered || (hasStack && tapExpanded));
  const isCollapsedStack = hasStack && !expanded;

  useEffect(() => {
    setPaused(expanded);
  }, [expanded, setPaused]);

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

  if (banners.length === 0) return null;

  const visibleDeckCount = Math.min(banners.length, 3);
  const deckHeight = isCollapsedStack
    ? CARD_HEIGHT + (visibleDeckCount - 1) * STACK_OFFSET
    : banners.length * CARD_HEIGHT + Math.max(0, banners.length - 1) * CARD_GAP;

  return (
    <div
      aria-live="polite"
      aria-label="Message notifications"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="pointer-events-none fixed inset-x-3 top-[max(env(safe-area-inset-top),0.75rem)] z-[250] flex flex-col items-center sm:inset-x-auto sm:right-4 sm:top-4 sm:w-[360px] sm:items-end"
    >
      {/* Compact control bar when >2 notifications are expanded */}
      <AnimatePresence>
        {hasStack && expanded && (
          <motion.div
            key="notif-bar"
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={SPRING_SNAPPY}
            className="tg-glass pointer-events-auto mb-1.5 flex w-full max-w-[360px] items-center justify-between rounded-full px-3 py-1 text-[11.5px] font-medium text-muted"
          >
            <span className="tabular-nums">{banners.length} notifications</span>
            <div className="flex items-center gap-1.5">
              {tapExpanded && (
                <button
                  type="button"
                  onClick={() => setTapExpanded(false)}
                  className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-muted transition-colors hover:bg-raised hover:text-ink"
                >
                  <ChevronUp className="size-3" aria-hidden="true" /> Stack
                </button>
              )}
              <button
                type="button"
                onClick={dismissAll}
                className="rounded-full px-2 py-0.5 font-semibold text-accent-text transition-colors hover:bg-accent-subtle"
              >
                Clear all
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scroll-bounded container so expanded lists never overflow off-screen */}
      <div
        className={cn(
          "w-full max-w-[360px]",
          expanded && banners.length > 4
            ? "pointer-events-auto max-h-[min(62dvh,420px)] overflow-y-auto overflow-x-hidden overscroll-contain pr-0.5"
            : "overflow-visible",
        )}
      >
        <div
          className="relative w-full transition-[height] duration-200 ease-out"
          style={{ height: deckHeight }}
        >
          <AnimatePresence initial={false}>
            {banners.map((item, index) => {
              const hiddenInStack = isCollapsedStack && index >= 3;
              const y = isCollapsedStack
                ? Math.min(index, 2) * STACK_OFFSET
                : index * (CARD_HEIGHT + CARD_GAP);
              const scale = isCollapsedStack ? 1 - Math.min(index, 2) * 0.045 : 1;
              const opacity = hiddenInStack
                ? 0
                : isCollapsedStack
                  ? index === 0
                    ? 1
                    : index === 1
                      ? 0.88
                      : 0.68
                  : 1;
              const zIndex = banners.length - index;
              const isInteractive = !isCollapsedStack || index === 0;

              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: -18, scale: 0.94 }}
                  animate={{ opacity, y, scale }}
                  exit={{ opacity: 0, y: -14, scale: 0.94 }}
                  transition={SPRING_PANEL}
                  style={{ zIndex, transformOrigin: "top center" }}
                  className="absolute inset-x-0 top-0"
                >
                  <NotificationCard
                    item={item}
                    interactive={isInteractive}
                    onOpen={() => {
                      dismiss(item.id);
                      router.push(item.roomHref);
                    }}
                    onMute={() => void muteRoom(item.roomId, item.roomTitle, item.id)}
                    onDismiss={() => dismiss(item.id)}
                  />
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </div>

      {/* Stacked count pill below the deck (hover on desktop or tap on mobile to expand) */}
      <AnimatePresence>
        {isCollapsedStack && (
          <motion.button
            key="stack-pill"
            type="button"
            initial={{ opacity: 0, y: -6, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.92 }}
            transition={SPRING_SNAPPY}
            onClick={() => setTapExpanded(true)}
            className="tg-glass pointer-events-auto mt-1.5 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold text-ink shadow-md transition-colors hover:bg-raised"
          >
            <ChevronDown className="size-3 text-accent-text" aria-hidden="true" />
            <span>+{banners.length - 1} more notifications</span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
