"use client";

import { useEffect, useRef } from "react";
import { sileo } from "sileo";
import { useAudio } from "../stores/audio";

/** Owns the single <audio> element and mirrors its state into the store and the OS media controls. */
export function AudioEngine() {
  const ref = useRef<HTMLAudioElement>(null);
  const track = useAudio((state) => state.track);
  const sync = useAudio((state) => state.sync);

  useEffect(() => {
    useAudio.getState().attach(ref.current);
    return () => {
      useAudio.getState().close();
      useAudio.getState().attach(null);
    };
  }, []);

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    if (!track) {
      session.metadata = null;
      return;
    }
    session.metadata = new MediaMetadata({ title: track.title, artist: track.artist ?? "Gosip", album: "Gosip" });
    const audio = useAudio.getState;
    session.setActionHandler("play", () => audio().toggle());
    session.setActionHandler("pause", () => audio().pause());
    session.setActionHandler("seekbackward", () => audio().skip(-10));
    session.setActionHandler("seekforward", () => audio().skip(10));
    session.setActionHandler("seekto", (details) => details.seekTime != null && audio().seek(details.seekTime));
    return () => {
      for (const action of ["play", "pause", "seekbackward", "seekforward", "seekto"] as const) {
        session.setActionHandler(action, null);
      }
    };
  }, [track]);

  return (
    <audio
      ref={ref}
      preload="none"
      hidden
      onPlay={() => sync({ playing: true })}
      onPause={() => sync({ playing: false })}
      onWaiting={() => sync({ buffering: true })}
      onPlaying={() => sync({ buffering: false, playing: true })}
      onCanPlay={() => sync({ buffering: false })}
      onTimeUpdate={(event) => sync({ currentTime: event.currentTarget.currentTime })}
      onDurationChange={(event) => {
        const { duration } = event.currentTarget;
        if (Number.isFinite(duration)) sync({ duration });
      }}
      onEnded={() => sync({ playing: false, currentTime: 0 })}
      onError={(event) => {
        if (!event.currentTarget.getAttribute("src")) return;
        sync({ playing: false, buffering: false });
        sileo.error({ title: "Couldn't play this audio", description: "The file may be damaged or in an unsupported format." });
      }}
    />
  );
}
