"use client";

import { useMemo, type PointerEvent } from "react";
import { hashString } from "@/lib/format";
import { cn } from "@/lib/cn";

function seededBars(seed: string, count: number) {
  let state = hashString(seed) || 1;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const raw = Array.from({ length: count }, () => 0.2 + random() * 0.8);
  return raw.map((value, i) => (value + (raw[i - 1] ?? value) + (raw[i + 1] ?? value)) / 3);
}

function resample(peaks: number[], count: number) {
  const max = Math.max(...peaks, 0.01);
  return Array.from({ length: count }, (_, i) => {
    const start = Math.floor((i * peaks.length) / count);
    const end = Math.max(start + 1, Math.floor(((i + 1) * peaks.length) / count));
    const slice = peaks.slice(start, end);
    const value = slice.reduce((sum, peak) => sum + peak, 0) / slice.length / max;
    return 0.12 + value * 0.88;
  });
}

/**
 * Real peaks when they were captured at record time (voice messages); otherwise a
 * decorative, stable-per-message shape, since real peaks would mean decoding every file.
 */
export function Waveform({
  seed,
  peaks,
  progress,
  onSeek,
  bars = 32,
  mine,
  className,
}: {
  seed: string;
  peaks?: number[];
  progress: number;
  onSeek?: (fraction: number) => void;
  bars?: number;
  mine?: boolean;
  className?: string;
}) {
  const heights = useMemo(
    () => (peaks && peaks.length >= 4 ? resample(peaks, bars) : seededBars(seed, bars)),
    [peaks, seed, bars],
  );

  const seekFromPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (!onSeek) return;
    const rect = event.currentTarget.getBoundingClientRect();
    onSeek(Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1));
  };

  return (
    <div
      role={onSeek ? "slider" : undefined}
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      onPointerDown={(event) => {
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        seekFromPointer(event);
      }}
      onPointerMove={(event) => {
        if (event.buttons === 1) seekFromPointer(event);
      }}
      className={cn(
        "flex h-7 min-w-0 w-full touch-none items-center gap-[2px] overflow-hidden",
        onSeek && "cursor-pointer",
        className,
      )}
    >
      {heights.map((height, index) => {
        const played = index / heights.length < progress;
        return (
          <span
            key={index}
            className={cn(
              "min-w-0 flex-1 rounded-full transition-colors duration-100",
              mine
                ? played
                  ? "bg-white"
                  : "bg-white/30"
                : played
                  ? "bg-accent"
                  : "bg-line-strong",
            )}
            style={{ height: `${Math.round(height * 100)}%` }}
          />
        );
      })}
    </div>
  );
}
