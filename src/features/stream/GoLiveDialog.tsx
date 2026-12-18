"use client";

import { AlertTriangle, Camera, Info, Mic, MonitorUp, Video, Volume2 } from "lucide-react";
import { motion } from "motion/react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";
import { SPRING_PILL } from "@/lib/motion";
import type { Room } from "@/shared/chat";
import { getStreamCapabilities, streamEngine, type StreamCapabilities } from "./engine";
import {
  useStreamStore,
  type CameraFacingMode,
  type StreamQuality,
  type StreamSource,
} from "./store";

export function GoLiveDialog({ room }: { room: Room }) {
  const open = useStreamStore((state) => state.goLiveOpen);
  const setOpen = useStreamStore((state) => state.setGoLiveOpen);
  const defaultQuality = useStreamStore((state) => state.quality);

  const [capabilities, setCapabilities] = useState<StreamCapabilities>({
    isSecureContext: true,
    canShareScreen: true,
    canShareCamera: true,
    canUseMic: true,
  });
  const [source, setSource] = useState<StreamSource>("screen");
  const [facingMode, setFacingMode] = useState<CameraFacingMode>("user");
  const [title, setTitle] = useState("");
  const [quality, setQuality] = useState<StreamQuality>(defaultQuality);
  const [includeSystemAudio, setIncludeSystemAudio] = useState(true);
  const [includeMic, setIncludeMic] = useState(false);
  const [starting, setStarting] = useState(false);

  const [prevOpen, setPrevOpen] = useState(false);
  if (open && !prevOpen) {
    setPrevOpen(true);
    const caps = getStreamCapabilities();
    setCapabilities(caps);
    const initialSource: StreamSource = caps.canShareScreen ? "screen" : "camera";
    setSource(initialSource);
    setIncludeMic(initialSource === "camera");
    if (!caps.canShareScreen) {
      setQuality("720p30");
    }
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  const handleSourceChange = (next: StreamSource) => {
    if (next === "screen" && !capabilities.canShareScreen) return;
    if (next === "camera" && !capabilities.canShareCamera) return;
    setSource(next);
    setIncludeMic(next === "camera");
  };

  const canStart =
    capabilities.isSecureContext &&
    ((source === "screen" && capabilities.canShareScreen) ||
      (source === "camera" && capabilities.canShareCamera));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (starting || !canStart) return;
    setStarting(true);
    try {
      const ok = await streamEngine.startHosting({
        room,
        title: title.trim(),
        source,
        facingMode,
        includeSystemAudio: source === "screen" ? includeSystemAudio : false,
        includeMic,
        quality,
      });
      if (ok) {
        setOpen(false);
        setTitle("");
      }
    } finally {
      setStarting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={
        <span className="flex items-center gap-2">
          {source === "camera" ? (
            <Video className="size-4 text-accent-text" aria-hidden="true" />
          ) : (
            <MonitorUp className="size-4 text-accent-text" aria-hidden="true" />
          )}
          Go live
        </span>
      }
      description={
        source === "camera"
          ? "Stream live video from your front or back camera right inside this chat."
          : "Share your screen and audio right inside this chat so anyone here can watch live."
      }
      className="max-w-[430px]"
    >
      <form onSubmit={submit} className="space-y-4">
        {!capabilities.isSecureContext && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-3 py-2.5 text-xs text-ink">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-400" aria-hidden="true" />
            <p className="leading-relaxed text-muted">
              <strong className="font-semibold text-ink">HTTPS required:</strong> Browsers block camera and screen capture on unsecured{" "}
              <code className="rounded bg-raised px-1 py-0.5 text-[11px]">http://</code> links. Open Gosip over{" "}
              <strong className="text-ink">HTTPS</strong> to stream.
            </p>
          </div>
        )}

        <div>
          <span className="mb-1.5 block text-xs font-medium text-muted">Stream source</span>
          <div className="grid grid-cols-2 gap-1 rounded-full bg-input-pill p-1" role="radiogroup" aria-label="Stream source">
            {(
              [
                { id: "screen", label: "Screen", icon: MonitorUp, supported: capabilities.canShareScreen },
                { id: "camera", label: "Camera", icon: Camera, supported: capabilities.canShareCamera },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const selected = source === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={!opt.supported}
                  onClick={() => handleSourceChange(opt.id)}
                  className={cn(
                    "relative flex h-8 items-center justify-center gap-1.5 rounded-full text-xs font-medium transition-colors",
                    selected
                      ? "text-accent-text"
                      : opt.supported
                        ? "text-muted hover:text-ink"
                        : "cursor-not-allowed text-subtle/60",
                  )}
                >
                  {selected && (
                    <motion.span
                      layoutId="stream-source-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-full bg-accent-subtle"
                    />
                  )}
                  <Icon className="relative z-[1] size-3.5" aria-hidden="true" />
                  <span className="relative z-[1]">{opt.label}</span>
                  {!opt.supported && (
                    <span className="relative z-[1] text-[10px] opacity-75">(desktop)</span>
                  )}
                </button>
              );
            })}
          </div>

          {capabilities.isSecureContext && !capabilities.canShareScreen && capabilities.canShareCamera && (
            <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-subtle">
              <Info className="mt-0.5 size-3.5 shrink-0 text-accent-text" aria-hidden="true" />
              <span>
                Mobile browsers don&apos;t allow web screen capture. Live Camera streaming is ready here — you can flip front/back cameras anytime.
              </span>
            </p>
          )}
        </div>

        <div>
          <label htmlFor="stream-title" className="mb-1.5 block text-xs font-medium text-muted">
            Stream title <span className="text-subtle">(optional)</span>
          </label>
          <input
            id="stream-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={source === "camera" ? "Live from my camera…" : "Watching together, gaming, coding…"}
            dir="auto"
            maxLength={80}
            className="h-10 w-full rounded-full bg-input-pill px-4 text-sm text-ink outline-none ring-1 ring-inset ring-line placeholder:text-subtle focus:ring-2 focus:ring-accent"
          />
        </div>

        {source === "camera" && (
          <div>
            <span className="mb-1.5 block text-xs font-medium text-muted">Camera lens</span>
            <div className="grid grid-cols-2 gap-1 rounded-full bg-input-pill p-1" role="radiogroup" aria-label="Camera lens">
              {(
                [
                  { id: "user", label: "Front camera" },
                  { id: "environment", label: "Back camera" },
                ] as const
              ).map((opt) => {
                const selected = facingMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setFacingMode(opt.id)}
                    className={cn(
                      "relative h-8 rounded-full text-xs font-medium transition-colors",
                      selected ? "text-accent-text" : "text-muted hover:text-ink",
                    )}
                  >
                    {selected && (
                      <motion.span
                        layoutId="stream-lens-pill"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-full bg-accent-subtle"
                      />
                    )}
                    <span className="relative z-[1]">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <span className="mb-1.5 block text-xs font-medium text-muted">Stream quality</span>
          <div className="grid grid-cols-2 gap-1 rounded-full bg-input-pill p-1" role="radiogroup" aria-label="Stream quality">
            {(
              [
                { id: "1080p60", label: source === "camera" ? "1080p · HD" : "1080p · 60 FPS" },
                { id: "720p30", label: "720p · 30 FPS" },
              ] as const
            ).map((opt) => {
              const selected = quality === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setQuality(opt.id)}
                  className={cn(
                    "relative h-8 rounded-full text-xs font-medium transition-colors",
                    selected ? "text-accent-text" : "text-muted hover:text-ink",
                  )}
                >
                  {selected && (
                    <motion.span
                      layoutId="stream-quality-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-full bg-accent-subtle"
                    />
                  )}
                  <span className="relative z-[1]">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 rounded-[18px] bg-input-pill p-3">
          {source === "screen" && (
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-full bg-accent-subtle text-accent-text">
                  <Volume2 className="size-4" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-xs font-semibold text-ink">Share device / tab audio</span>
                  <span className="block text-[11px] text-subtle">Enable &ldquo;Share audio&rdquo; in the screen picker</span>
                </span>
              </span>
              <input
                type="checkbox"
                checked={includeSystemAudio}
                onChange={(e) => setIncludeSystemAudio(e.target.checked)}
                className="size-4 accent-[var(--accent)]"
              />
            </label>
          )}

          <label
            className={cn(
              "flex cursor-pointer items-center justify-between gap-3",
              source === "screen" && "border-t border-line pt-2.5",
            )}
          >
            <span className="flex items-center gap-2.5">
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-full",
                  includeMic ? "bg-accent-subtle text-accent-text" : "bg-raised text-muted",
                )}
              >
                <Mic className="size-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-xs font-semibold text-ink">Include microphone</span>
                <span className="block text-[11px] text-subtle">
                  {source === "camera"
                    ? "Stream your voice live with your camera"
                    : "Mix your voice cleanly with screen audio"}
                </span>
              </span>
            </span>
            <input
              type="checkbox"
              checked={includeMic}
              onChange={(e) => setIncludeMic(e.target.checked)}
              className="size-4 accent-[var(--accent)]"
            />
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={starting || !canStart}>
            {starting ? (
              <Spinner className="size-4" />
            ) : source === "camera" ? (
              <>
                <Video className="size-4" aria-hidden="true" /> Start live camera
              </>
            ) : (
              <>
                <MonitorUp className="size-4" aria-hidden="true" /> Choose screen &amp; go live
              </>
            )}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
