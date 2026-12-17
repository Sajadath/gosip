"use client";

let audioCtx: AudioContext | null = null;
let lastPlayedAt = 0;

/** Plays a subtle, warm two-note glass chime using Web Audio API (zero external asset downloads). */
export function playNotificationChime() {
  if (typeof window === "undefined") return;
  const nowMs = Date.now();
  if (nowMs - lastPlayedAt < 1_100) return;
  lastPlayedAt = nowMs;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === "suspended") {
      void audioCtx.resume().catch(() => undefined);
    }
    if (audioCtx.state !== "running") return;

    const now = audioCtx.currentTime;
    const notes = [
      { freq: 659.25, start: 0, dur: 0.14, gain: 0.065 }, // E5
      { freq: 880.0, start: 0.075, dur: 0.22, gain: 0.055 }, // A5
    ];

    for (const note of notes) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(note.gain, now + note.start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.dur);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.02);
    }
  } catch {
    // Autoplay blocked before first user gesture — ignore silently
  }
}
