"use client";

import { Eye, MonitorOff, MonitorPlay, Radio, Square, Volume2 } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { cn } from "@/lib/cn";
import type { Message, Room } from "@/shared/chat";
import { formatDuration } from "@/shared/files";
import { streamEngine } from "./engine";
import { useStreamStore } from "./store";

/** Distinguished frosted-glass Live Stream Card rendered inside the chat timeline. */
export function StreamCard({
  room,
  message,
  mine,
  meta,
}: {
  room: Room;
  message: Message;
  mine: boolean;
  meta?: ReactNode;
}) {
  const card = message.stream;
  const liveStream = useStreamStore((state) =>
    card ? state.streams.find((s) => s.id === card.id) : undefined,
  );
  const mode = useStreamStore((state) => state.mode);
  const activeStreamId = useStreamStore((state) => state.activeStreamId);
  const setLayout = useStreamStore((state) => state.setLayout);

  if (!card) return null;

  const isLive = !!liveStream && !card.endedAt;
  const isHostingThis = mode === "hosting" && activeStreamId === card.id;
  const isWatchingThis = mode === "watching" && activeStreamId === card.id;
  const viewerCount = liveStream?.viewers.length ?? 0;

  if (!isLive) {
    return (
      <div
        className={cn(
          "relative w-[min(21rem,78vw)] overflow-hidden rounded-[22px] border border-white/15 bg-[var(--glass-bg)] text-ink shadow-lg backdrop-blur-2xl backdrop-saturate-150",
          "dark:border-white/12 dark:shadow-[0_12px_32px_rgba(0,0,0,0.4)]",
        )}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
        />
        <div className="flex items-center gap-3 px-3.5 pb-2.5 pt-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-line bg-raised/80 text-subtle shadow-inner">
            <MonitorOff className="size-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="rounded-full bg-raised px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-subtle">
                Ended
              </span>
              {card.duration ? (
                <span className="text-[11px] tabular-nums text-subtle">{formatDuration(card.duration)}</span>
              ) : null}
            </div>
            <p className="mt-0.5 truncate text-sm font-semibold text-ink" dir="auto">
              {card.title}
            </p>
            <p className="truncate text-[11.5px] text-muted">
              {message.sender.name} · Live stream ended
            </p>
          </div>
        </div>
        {meta && (
          <div className="flex items-center justify-end border-t border-line/60 bg-black/[0.04] px-3.5 py-1.5 dark:bg-white/[0.03]">
            {meta}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={cn(
        "relative w-[min(22.5rem,80vw)] overflow-hidden rounded-[22px] border border-rose-400/35 text-ink shadow-xl backdrop-blur-2xl backdrop-saturate-150",
        "bg-[linear-gradient(145deg,color-mix(in_oklab,var(--glass-bg)_82%,rgba(244,63,94,0.22)),color-mix(in_oklab,var(--glass-bg)_88%,rgba(135,116,225,0.22)))]",
        "dark:shadow-[0_14px_38px_rgba(0,0,0,0.5),0_0_24px_rgba(244,63,94,0.14)]",
      )}
    >
      {/* Subtle luminous specular edge + ambient top glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-rose-300/60 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-rose-500/20 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-10 -left-10 size-28 rounded-full bg-accent/20 blur-2xl"
      />

      {/* Top Glass Header Ribbon */}
      <div className="relative flex items-center justify-between gap-2 border-b border-white/12 bg-black/[0.06] px-3.5 py-2 dark:bg-white/[0.04]">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-500 dark:text-rose-400">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-rose-400 opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-rose-500" />
          </span>
          Live Broadcast
        </span>
        <div className="flex items-center gap-2 text-[11px] font-medium text-muted">
          <span className="inline-flex items-center gap-1 rounded-full bg-black/10 px-2 py-0.5 tabular-nums dark:bg-white/10">
            <Eye className="size-3 text-rose-400" aria-hidden="true" />
            {viewerCount}
          </span>
          {liveStream.hasAudio && (
            <span className="inline-flex items-center gap-1 rounded-full bg-black/10 px-2 py-0.5 dark:bg-white/10">
              <Volume2 className="size-3 text-accent-text" aria-hidden="true" /> Audio
            </span>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="relative flex flex-col gap-3 p-3.5">
        <div className="flex items-center gap-3">
          <div className="relative shrink-0">
            <Avatar
              name={message.sender.name}
              src={message.sender.avatarUrl}
              className="size-12 ring-2 ring-rose-500/80 shadow-md"
            />
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-rose-600 to-pink-500 px-1.5 py-[1px] text-[9px] font-bold tracking-wider text-white shadow-sm">
              LIVE
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1 truncate text-xs font-medium text-muted">
              <Radio className="size-3 shrink-0 text-rose-400" aria-hidden="true" />
              <span className="truncate">{mine ? "You are live" : `${message.sender.name} is streaming`}</span>
            </p>
            <p className="mt-0.5 truncate text-[15.5px] font-bold tracking-tight text-ink" dir="auto">
              {liveStream.title}
            </p>
          </div>
        </div>

        {/* Viewer Avatars + Action CTA */}
        <div className="flex items-center justify-between gap-2">
          {liveStream.viewers.length > 0 ? (
            <div className="flex items-center gap-2">
              <span className="flex -space-x-1.5">
                {liveStream.viewers.slice(0, 4).map((v) => (
                  <span key={v.peerId} className="flex rounded-full ring-2 ring-surface">
                    <Avatar name={v.name} src={v.avatarUrl} className="size-5.5 text-[8px]" />
                  </span>
                ))}
              </span>
              <span className="text-[11px] font-medium text-muted">watching</span>
            </div>
          ) : (
            <span className="text-[11.5px] text-muted">Tap to watch live</span>
          )}

          <div className="flex items-center gap-1.5">
            {isHostingThis ? (
              <>
                <button
                  type="button"
                  onClick={() => setLayout("theater")}
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-full border border-white/15 bg-white/15 px-3 text-xs font-semibold text-ink backdrop-blur-md transition-colors hover:bg-white/25 dark:text-white"
                >
                  <MonitorPlay className="size-3.5" aria-hidden="true" /> Open
                </button>
                <button
                  type="button"
                  onClick={() => void streamEngine.stopHosting(room)}
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-full bg-rose-600 px-3 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-rose-500"
                >
                  <Square className="size-3 fill-current" aria-hidden="true" /> End
                </button>
              </>
            ) : isWatchingThis ? (
              <button
                type="button"
                onClick={() => setLayout("theater")}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-semibold text-accent-ink shadow-sm transition-colors hover:bg-accent-hover"
              >
                <MonitorPlay className="size-3.5" aria-hidden="true" /> Watching · Open
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void streamEngine.joinStream(room, liveStream)}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-full bg-gradient-to-r from-rose-600 to-accent px-4 text-xs font-semibold text-white shadow-md transition-transform hover:brightness-110 active:scale-95"
              >
                <MonitorPlay className="size-3.5" aria-hidden="true" /> Join live
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Footer Meta */}
      {meta && (
        <div className="relative flex items-center justify-end border-t border-white/10 bg-black/[0.05] px-3.5 py-1.5 dark:bg-white/[0.03]">
          {meta}
        </div>
      )}
    </div>
  );
}
