"use client";

import { useAudioManager } from "@/stores/audio/useAudioManager";
import { Pause, Play, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

type Props = {
  src: string;
  fileName: string;
};

function formatTime(seconds: number) {
  if (!seconds) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function ChatAudioPlayer({ src, fileName }: Props) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const { volume, setVolume, setGlobalPlayingAudio, setShowGlobalAudioLayer } =
    useAudioManager((state) => state);

  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  // 🔥 Auto pause other players
  useEffect(() => {
    const handleExternalPlay = (e: Event) => {
      const customEvent = e as CustomEvent<string>;

      if (customEvent.detail !== src) {
        audioRef.current?.pause();
        setPlaying(false);
      }
    };

    window.addEventListener("audio-play", handleExternalPlay);

    return () => {
      window.removeEventListener("audio-play", handleExternalPlay);
    };
  }, [src]);

  const handlePlay = useCallback(() => {
    if (!audioRef.current) return;

    // lazy load
    if (!loaded) {
      audioRef.current.src = src;
      setLoaded(true);
    }

    // notify others
    window.dispatchEvent(new CustomEvent("audio-play", { detail: src }));

    audioRef.current.play();
    setPlaying(true);
  }, [loaded, src]);

  const handlePause = () => {
    audioRef.current?.pause();
    setPlaying(false);
  };

  const togglePlay = useCallback(() => {
    if (!audioRef.current) return;
    if (playing) {
      handlePause();
    } else {
      handlePlay();
      setShowGlobalAudioLayer(true);
    }
  }, [handlePlay, playing, setShowGlobalAudioLayer]);

  const handleTimeUpdate = () => {
    if (!audioRef.current) return;
    setCurrentTime(audioRef.current.currentTime);
  };

  const handleLoadedMetadata = () => {
    if (!audioRef.current) return;
    setDuration(audioRef.current.duration);
  };

  const handleSeek = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = Number(e.target.value);
    if (!audioRef.current) return;
    audioRef.current.currentTime = value;
    setCurrentTime(value);
  }, []);

  const handleVolumeChange = useCallback(
    (value: number) => {
      setVolume(value);
      if (audioRef.current) {
        audioRef.current.volume = value;
      }
    },
    [setVolume],
  );

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  useEffect(() => {
    setGlobalPlayingAudio({
      fileName,
      isPlaying: playing,
      currentTime,
      duration,
      togglePlay,
      pause: togglePlay,
      handleSeek,
      handleVolumeChange,
    });
  }, [
    playing,
    fileName,
    currentTime,
    duration,
    togglePlay,
    handleSeek,
    handleVolumeChange,
    setGlobalPlayingAudio,
  ]);

  return (
    <>
      <div className="flex flex-col gap-2 bg-neutral-950/80 text-white rounded-2xl px-4 py-4 w-63 md:w-100 shadow-md">
        {/* Hidden audio */}
        <audio
          ref={audioRef}
          preload="metadata"
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onEnded={() => {
            setPlaying(false);
            setCurrentTime(0);
          }}
        />

        <p className="text-xs truncate border-l-2 border-secondary pl-2">
          {fileName}
        </p>

        {/* Top Row */}
        <div className="flex my-1 items-center gap-3">
          <button
            onClick={togglePlay}
            className="w-10 h-10 flex items-center justify-center rounded-full text-secondary  bg-secondary/15 ring-secondary ring-1"
          >
            {playing ? <Pause size={20} /> : <Play size={20} />}
          </button>

          {/* Progress bar */}
          <div className="flex-1">
            <input
              type="range"
              min={0}
              max={duration || 0}
              value={currentTime}
              onChange={handleSeek}
              className="custom-range"
              style={{
                background: `linear-gradient(
                to right,
                #fff ${progressPercent}%,
                #4d4d4d ${progressPercent}%
              )`,
              }}
            />
          </div>
        </div>

        {/* Bottom Row */}
        <div className="flex justify-between text-xs text-neutral-400 ">
          <span>
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
          {/* Volume */}
          <div className="flex items-center gap-2 w-25 group">
            <Volume2
              size={16}
              className="text-neutral-400 group-hover:text-secondary transition"
            />
            <div className="relative w-full h-1.5 bg-neutral-700 rounded-full overflow-hidden">
              {/* Filled bar */}
              <div
                className="absolute top-0 left-0 h-full bg-secondary transition-all"
                style={{ width: `${volume * 100}%` }}
              />
              {/* Invisible range input (for interaction) */}
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="absolute top-0 left-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
