"use client";

import { Mic, Pause, Play } from "lucide-react";
import type { Attachment } from "@/shared/chat";
import { formatBytes, formatDuration } from "@/shared/files";
import { Avatar } from "@/components/ui/Avatar";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";
import { useAudio, type Track } from "../../stores/audio";
import { Waveform } from "./Waveform";

export function AudioAttachment({
  messageId,
  attachment,
  sender,
}: {
  messageId: string;
  attachment: Attachment;
  sender: string;
}) {
  const active = useAudio((state) => state.track?.id === messageId);
  const playing = useAudio((state) => state.track?.id === messageId && state.playing);
  const buffering = useAudio((state) => state.track?.id === messageId && state.buffering);
  const currentTime = useAudio((state) => (state.track?.id === messageId ? state.currentTime : 0));
  const liveDuration = useAudio((state) => (state.track?.id === messageId ? state.duration : 0));
  const rate = useAudio((state) => state.rate);
  const duration = (Number.isFinite(liveDuration) && liveDuration) || attachment.duration || 0;
  const voice = !!attachment.voice;

  const track: Track = {
    id: messageId,
    src: attachment.url,
    title: voice ? `Voice message from ${sender}` : attachment.fileName,
    artist: sender,
    size: attachment.size,
    duration: attachment.duration,
  };

  const toggle = () => useAudio.getState().toggle(track);
  const elapsed = active ? currentTime : 0;

  return (
    <div className="flex w-[min(19rem,70vw)] items-center gap-3 p-2 pr-3" onClick={(event) => event.stopPropagation()}>
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause" : voice ? "Play voice message" : "Play"}
          className="flex size-11 items-center justify-center rounded-full bg-accent text-accent-ink shadow-[0_6px_20px_-6px_var(--color-accent)] transition active:scale-95"
        >
          {buffering ? (
            <Spinner className="size-5" />
          ) : playing ? (
            <Pause className="size-5 fill-current" />
          ) : (
            <Play className="ml-0.5 size-5 fill-current" />
          )}
        </button>
        {voice && (
          <span className="absolute -bottom-1 -right-1 rounded-full ring-2 ring-surface">
            <Avatar name={sender} className="size-5 text-[7px]" />
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <Waveform
          seed={messageId}
          peaks={attachment.waveform}
          progress={duration ? elapsed / duration : 0}
          onSeek={active && duration ? (fraction) => useAudio.getState().seek(fraction * duration) : undefined}
        />
        <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] tabular-nums text-muted">
          <span className={cn(active && "text-accent-soft")}>
            {active ? formatDuration(currentTime) : duration ? formatDuration(duration) : "--:--"}
            {active && rate !== 1 && <span className="ml-1.5 font-semibold">{rate}×</span>}
          </span>
          {voice ? (
            <span className="flex items-center gap-1 text-subtle">
              <Mic className="size-3" /> Voice
            </span>
          ) : (
            <span className="truncate" dir="auto" title={attachment.fileName}>
              {attachment.size ? formatBytes(attachment.size) : attachment.fileName}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
