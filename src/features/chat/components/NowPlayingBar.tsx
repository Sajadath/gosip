"use client";

import { Pause, Play, RotateCcw, RotateCw, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import WaveSurfer from "wavesurfer.js";
import { IconButton } from "@/components/ui/IconButton";
import { Spinner } from "@/components/ui/Spinner";
import { SPRING_SNAPPY, TRANSITION_COLLAPSE } from "@/lib/motion";
import { useTheme } from "@/lib/theme";
import { formatDuration } from "@/shared/files";
import { useAudio } from "../stores/audio";

/** Decoding needs the whole file in memory, so very large tracks get a plain progress bar instead. */
const WAVEFORM_MAX_BYTES = 30 * 1024 * 1024;

function LiveWaveform() {
  const containerRef = useRef<HTMLDivElement>(null);
  const track = useAudio((state) => state.track);
  const element = useAudio((state) => state.element);
  const { resolved } = useTheme();
  const trackId = track?.id;
  const trackSrc = track?.src;

  useEffect(() => {
    if (!containerRef.current || !element || !trackSrc) return;
    const isDark = resolved === "dark";
    const surfer = WaveSurfer.create({
      container: containerRef.current,
      media: element,
      url: new URL(trackSrc, window.location.href).href,
      height: 24,
      barWidth: 2,
      barGap: 2,
      barRadius: 2,
      cursorWidth: 0,
      normalize: true,
      dragToSeek: true,
      hideScrollbar: true,
      waveColor: isDark ? "rgba(255,255,255,0.22)" : "rgba(24,20,42,0.2)",
      progressColor: isDark ? "#a594f9" : "#7660d9",
    });
    surfer.on("error", () => undefined);
    return () => surfer.destroy();
  }, [element, trackId, trackSrc, resolved]);

  return <div ref={containerRef} className="h-6 w-full" />;
}

function ProgressTrack() {
  const currentTime = useAudio((state) => state.currentTime);
  const duration = useAudio((state) => state.duration);
  const seek = useAudio((state) => state.seek);
  const percent = duration ? (currentTime / duration) * 100 : 0;
  return (
    <input
      type="range"
      min={0}
      max={duration || 0}
      step={0.1}
      value={currentTime}
      onChange={(event) => seek(Number(event.target.value))}
      aria-label="Seek audio"
      className="h-6 w-full cursor-pointer appearance-none bg-transparent [&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-[linear-gradient(to_right,var(--accent)_var(--p),var(--line-strong)_var(--p))] [&::-webkit-slider-thumb]:-mt-1 [&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-accent"
      style={{ ["--p" as string]: `${percent}%` }}
    />
  );
}

export function NowPlayingBar() {
  const track = useAudio((state) => state.track);
  const playing = useAudio((state) => state.playing);
  const buffering = useAudio((state) => state.buffering);
  const currentTime = useAudio((state) => state.currentTime);
  const duration = useAudio((state) => state.duration);
  const rate = useAudio((state) => state.rate);
  const { toggle, skip, cycleRate, close } = useAudio.getState();

  if (!track) return null;
  const useWaveform = !track.size || track.size <= WAVEFORM_MAX_BYTES;

  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={TRANSITION_COLLAPSE}
      className="overflow-hidden"
    >
      <div className="flex items-center gap-2 border-t border-line px-3 py-1.5 sm:gap-2.5 sm:px-4">
        <motion.button
          type="button"
          onClick={() => toggle()}
          aria-label={playing ? "Pause" : "Play"}
          whileTap={{ scale: 0.9 }}
          transition={SPRING_SNAPPY}
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink transition-colors duration-150 hover:bg-accent-hover"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={buffering ? "loading" : playing ? "pause" : "play"}
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
              transition={SPRING_SNAPPY}
              className="flex"
            >
              {buffering ? (
                <Spinner className="size-4" />
              ) : playing ? (
                <Pause className="size-3.5 fill-current" aria-hidden="true" />
              ) : (
                <Play className="ml-0.5 size-3.5 fill-current" aria-hidden="true" />
              )}
            </motion.span>
          </AnimatePresence>
        </motion.button>
        <IconButton label="Back 10 seconds" size="icon-sm" onClick={() => skip(-10)} className="hidden sm:inline-flex" tooltipSide="bottom">
          <RotateCcw aria-hidden="true" />
        </IconButton>
        <IconButton label="Forward 10 seconds" size="icon-sm" onClick={() => skip(10)} className="hidden sm:inline-flex" tooltipSide="bottom">
          <RotateCw aria-hidden="true" />
        </IconButton>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="truncate text-xs font-medium text-ink" dir="auto">
              {track.title}
              {track.artist && <span className="text-muted"> · {track.artist}</span>}
            </p>
            <span className="shrink-0 text-[11px] tabular-nums text-subtle">
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>
          </div>
          {useWaveform ? <LiveWaveform /> : <ProgressTrack />}
        </div>

        <button
          type="button"
          onClick={cycleRate}
          aria-label="Playback speed"
          className="h-7 shrink-0 rounded-full bg-input-pill px-2.5 text-[11px] font-semibold tabular-nums text-muted transition-colors hover:bg-raised hover:text-ink"
        >
          {rate}×
        </button>
        <IconButton label="Close player" size="icon-sm" onClick={close} tooltipSide="bottom">
          <X aria-hidden="true" />
        </IconButton>
      </div>
    </motion.div>
  );
}
