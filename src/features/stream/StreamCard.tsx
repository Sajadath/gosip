"use client";

import { Eye, MonitorOff, MonitorPlay, Square, Volume2 } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { cn } from "@/lib/cn";
import type { Message, Room } from "@/shared/chat";
import { formatDuration } from "@/shared/files";
import { streamEngine } from "./engine";
import { useStreamStore } from "./store";

/** Rich Discord-style Live Stream Card rendered directly inside the chat timeline. */
export function StreamCard({
  room,
  message,
  mine,
}: {
  room: Room;
  message: Message;
  mine: boolean;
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
          "flex w-[min(20rem,76vw)] items-center gap-3 px-3 py-2.5",
          mine ? "text-white/90" : "text-ink",
        )}
      >
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            mine ? "bg-white/15 text-white/80" : "bg-raised text-subtle",
          )}
        >
          <MonitorOff className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold" dir="auto">
            {card.title}
          </p>
          <p className={cn("text-xs", mine ? "text-white/75" : "text-subtle")}>
            Stream ended{card.duration ? ` · ${formatDuration(card.duration)}` : ""}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex w-[min(21.5rem,78vw)] flex-col gap-2.5 p-3",
        mine ? "text-white" : "text-ink",
      )}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-start gap-3">
        <div className="relative shrink-0">
          <Avatar name={message.sender.name} src={message.sender.avatarUrl} className="size-11 ring-2 ring-rose-500/80" />
          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-rose-600 px-1.5 py-[1px] text-[9px] font-bold tracking-wider text-white shadow-sm">
            LIVE
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="size-2 animate-pulse rounded-full bg-rose-400" aria-hidden="true" />
            <span className={cn("truncate text-xs font-semibold", mine ? "text-white/85" : "text-rose-400")}>
              {message.sender.name} is streaming
            </span>
          </div>
          <p className="mt-0.5 truncate text-[15px] font-semibold leading-snug" dir="auto">
            {liveStream.title}
          </p>
          <div className={cn("mt-1 flex flex-wrap items-center gap-2.5 text-[11.5px]", mine ? "text-white/80" : "text-muted")}>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Eye className="size-3" aria-hidden="true" />
              {viewerCount} watching
            </span>
            {liveStream.hasAudio && (
              <span className="inline-flex items-center gap-1">
                <Volume2 className="size-3" aria-hidden="true" /> Audio
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Viewer avatars + Join / Open / End action */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        {liveStream.viewers.length > 0 ? (
          <span className="flex -space-x-1.5">
            {liveStream.viewers.slice(0, 4).map((v) => (
              <span
                key={v.peerId}
                className={cn("flex rounded-full ring-2", mine ? "ring-bubble-mine" : "ring-bubble-other")}
              >
                <Avatar name={v.name} src={v.avatarUrl} className="size-5 text-[8px]" />
              </span>
            ))}
          </span>
        ) : (
          <span className={cn("text-[11px]", mine ? "text-white/70" : "text-subtle")}>
            Click to watch live
          </span>
        )}

        <div className="flex items-center gap-1.5">
          {isHostingThis ? (
            <>
              <button
                type="button"
                onClick={() => setLayout("theater")}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors",
                  mine ? "bg-white/20 text-white hover:bg-white/30" : "bg-raised text-ink hover:bg-raised/80",
                )}
              >
                <MonitorPlay className="size-3.5" aria-hidden="true" /> Open
              </button>
              <button
                type="button"
                onClick={() => void streamEngine.stopHosting(room)}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-rose-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-rose-500"
              >
                <Square className="size-3 fill-current" aria-hidden="true" /> End
              </button>
            </>
          ) : isWatchingThis ? (
            <button
              type="button"
              onClick={() => setLayout("theater")}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors",
                mine ? "bg-white text-accent hover:bg-white/90" : "bg-accent text-accent-ink hover:bg-accent-hover",
              )}
            >
              <MonitorPlay className="size-3.5" aria-hidden="true" /> Watching · Open
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void streamEngine.joinStream(room, liveStream)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold shadow-sm transition-transform active:scale-95",
                mine ? "bg-white text-accent hover:bg-white/92" : "bg-accent text-accent-ink hover:bg-accent-hover",
              )}
            >
              <MonitorPlay className="size-3.5" aria-hidden="true" /> Join stream
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
