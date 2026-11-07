"use client";

import { useEffect, useRef, useState } from "react";
import { LIMITS } from "@/shared/chat";

export type RecorderState = "idle" | "requesting" | "recording" | "paused";

export interface VoiceRecording {
  file: File;
  duration: number;
  waveform: number[];
}

const FORMATS = [
  { mime: "audio/webm;codecs=opus", ext: "webm" },
  { mime: "audio/mp4", ext: "m4a" },
  { mime: "audio/ogg;codecs=opus", ext: "ogg" },
  { mime: "audio/webm", ext: "webm" },
];

const SAMPLE_MS = 80;
const LIVE_BARS = 40;
const MIN_SECONDS = 0.6;

export class RecorderError extends Error {}

/** Null when recording can work here, otherwise a human-readable reason it can't. */
export function recorderUnavailableReason(): string | null {
  if (typeof window === "undefined") return null;
  if (!window.isSecureContext) return "Voice messages need a secure connection (HTTPS or localhost).";
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
    return "This browser can't record audio.";
  }
  return null;
}

interface Session {
  stream: MediaStream;
  recorder: MediaRecorder;
  chunks: Blob[];
  context: AudioContext;
  analyser: AnalyserNode;
  samples: Float32Array<ArrayBuffer>;
  peaks: number[];
  format: (typeof FORMATS)[number];
  accumulatedMs: number;
  segmentStart: number | null;
  timer: number;
}

function elapsedMs(session: Session) {
  return session.accumulatedMs + (session.segmentStart === null ? 0 : performance.now() - session.segmentStart);
}

function bucket(peaks: number[], count: number): number[] {
  if (peaks.length === 0) return [];
  const max = Math.max(...peaks, 0.01);
  const length = Math.min(count, peaks.length);
  return Array.from({ length }, (_, i) => {
    const start = Math.floor((i * peaks.length) / length);
    const end = Math.max(start + 1, Math.floor(((i + 1) * peaks.length) / length));
    const slice = peaks.slice(start, end);
    return Math.round((Math.max(...slice) / max) * 100) / 100;
  });
}

function stamp() {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
}

function friendlyError(error: unknown) {
  const name = (error as DOMException)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Microphone access was blocked. Allow it in your browser's site settings.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone was found.";
  if (name === "NotReadableError") return "Your microphone is being used by another app.";
  return "Couldn't start recording.";
}

export function useVoiceRecorder({ onLimitReached }: { onLimitReached?: () => void } = {}) {
  const [state, setState] = useState<RecorderState>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const session = useRef<Session | null>(null);
  const limitHandler = useRef(onLimitReached);

  useEffect(() => {
    limitHandler.current = onLimitReached;
  });

  const teardown = (current: Session) => {
    window.clearInterval(current.timer);
    for (const track of current.stream.getTracks()) track.stop();
    void current.context.close().catch(() => undefined);
    if (session.current === current) session.current = null;
    setState("idle");
    setElapsed(0);
    setLevels([]);
  };

  const start = async () => {
    if (session.current || state === "requesting") return;
    const reason = recorderUnavailableReason();
    if (reason) throw new RecorderError(reason);

    setState("requesting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (error) {
      setState("idle");
      throw new RecorderError(friendlyError(error));
    }

    const format = FORMATS.find((candidate) => MediaRecorder.isTypeSupported(candidate.mime)) ?? FORMATS[0];
    const recorder = new MediaRecorder(stream, { mimeType: format.mime, audioBitsPerSecond: 64_000 });
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);

    const current: Session = {
      stream,
      recorder,
      chunks: [],
      context,
      analyser,
      samples: new Float32Array(analyser.fftSize),
      peaks: [],
      format,
      accumulatedMs: 0,
      segmentStart: performance.now(),
      timer: 0,
    };
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) current.chunks.push(event.data);
    };

    current.timer = window.setInterval(() => {
      if (current.segmentStart === null) return;
      analyser.getFloatTimeDomainData(current.samples);
      let sum = 0;
      for (const sample of current.samples) sum += sample * sample;
      const level = Math.min(1, Math.sqrt(sum / current.samples.length) * 5);
      current.peaks.push(level);
      setLevels((previous) => [...previous.slice(-(LIVE_BARS - 1)), level]);
      const seconds = elapsedMs(current) / 1000;
      setElapsed(seconds);
      if (seconds >= LIMITS.maxVoiceSeconds) limitHandler.current?.();
    }, SAMPLE_MS);

    stream.getAudioTracks()[0]?.addEventListener("ended", () => limitHandler.current?.());
    recorder.start(250);
    session.current = current;
    setState("recording");
  };

  const togglePause = () => {
    const current = session.current;
    if (!current) return;
    if (current.recorder.state === "recording") {
      current.recorder.pause();
      current.accumulatedMs = elapsedMs(current);
      current.segmentStart = null;
      setState("paused");
    } else if (current.recorder.state === "paused") {
      current.recorder.resume();
      current.segmentStart = performance.now();
      setState("recording");
    }
  };

  /** Finishes the recording. Resolves to null if it was too short to be worth sending. */
  const stop = () =>
    new Promise<VoiceRecording | null>((resolve) => {
      const current = session.current;
      if (!current) return resolve(null);
      const duration = elapsedMs(current) / 1000;
      current.segmentStart = null;

      const finish = () => {
        const type = current.format.mime.split(";")[0];
        const blob = new Blob(current.chunks, { type });
        teardown(current);
        if (duration < MIN_SECONDS || blob.size === 0) return resolve(null);
        resolve({
          file: new File([blob], `voice-${stamp()}.${current.format.ext}`, { type }),
          duration: Math.round(duration * 10) / 10,
          waveform: bucket(current.peaks, LIMITS.waveformBars),
        });
      };

      if (current.recorder.state === "inactive") finish();
      else {
        current.recorder.onstop = finish;
        current.recorder.stop();
      }
    });

  const cancel = () => {
    const current = session.current;
    if (!current) return;
    current.recorder.onstop = null;
    if (current.recorder.state !== "inactive") current.recorder.stop();
    teardown(current);
  };

  useEffect(
    () => () => {
      const current = session.current;
      if (!current) return;
      current.recorder.onstop = null;
      if (current.recorder.state !== "inactive") current.recorder.stop();
      window.clearInterval(current.timer);
      for (const track of current.stream.getTracks()) track.stop();
      void current.context.close().catch(() => undefined);
      session.current = null;
    },
    [],
  );

  return { state, elapsed, levels, start, stop, cancel, togglePause };
}
