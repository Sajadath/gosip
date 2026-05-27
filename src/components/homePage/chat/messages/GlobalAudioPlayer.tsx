"use client";

import { useAudioManager } from "@/stores/audio/useAudioManager";
import { motion } from "framer-motion";
import { Pause, Play, Volume2, X } from "lucide-react";

function formatTime(seconds: number) {
  if (!seconds) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function GlobalAudioPlayer() {
  const {
    playingAudio,
    volume,
    setGlobalPlayingAudio,
    setShowGlobalAudioLayer,
  } = useAudioManager((state) => state);

  const {
    fileName,
    isPlaying,
    currentTime,
    duration,
    togglePlay,
    pause,
    handleSeek,
    handleVolumeChange,
  } = playingAudio;

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  const handleClose = () => {
    if (isPlaying) pause();
    setGlobalPlayingAudio({
      fileName: "",
      isPlaying: false,
      currentTime: 0,
      duration: 0,
      togglePlay: () => {
        console.error("No togglePlay function has been set!");
      },
      pause: () => {
        console.error("No pause function has been set!");
      },
      handleSeek: () => {
        console.error("No handleSeek function has been set!");
      },
      handleVolumeChange: () => {
        console.error("No handleVolumeChange function has been set!");
      },
    });
    setShowGlobalAudioLayer(false);
  };

  return (
    <motion.div
      initial={{ y: -80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: -80, opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="fixed top-2 left-1/2 -translate-x-1/2 z-50 w-[95%] max-w-3xl"
    >
      <div className="relative rounded-2xl p-px overflow-hidden">
        <div className="animated-border pointer-events-none -z-1 blur-sm" />
        <div
          className={`flex relative  flex-col md:flex-row md:items-center gap-3 md:gap-4 px-4 rounded-2xl py-3  
            bg-neutral-900 backdrop-blur-sm border-x border-b border-white/20 
            shadow-xl transition-all duration-300
            ${isPlaying ? "shadow-[0_0_25px_rgba(255,255,255,0.08)] glowingShadow" : ""}
          `}
        >
          {/* borderAnimate */}

          {/* Top row (mobile) */}
          <div className="flex items-center justify-between md:hidden">
            <span className="text-sm truncate font-medium">{fileName}</span>

            <button onClick={handleClose}>
              <X size={18} className="text-neutral-400 hover:text-white" />
            </button>
          </div>

          {/* Left (desktop) */}
          <div className="hidden md:flex flex-col w-35">
            <span className="text-xs text-neutral-400">Now Playing</span>
            <span className="text-sm truncate font-medium text-white">
              {fileName}
            </span>
          </div>

          {/* Center */}
          <div className="flex flex-col-reverse flex-1 gap-2">
            {/* Timeline */}
            <div className="flex items-center gap-2 w-full">
              {/* Controls */}
              <div className="flex items-center justify-center gap-3">
                <button
                  onClick={togglePlay}
                  className="flex items-center justify-center 
                    rounded-full  text-primarry 
                    hover:scale-105 active:scale-95 transition"
                >
                  {isPlaying ? <Pause size={16} /> : <Play size={16} />}
                </button>
              </div>

              <span className="text-[10px] text-neutral-400 w-10 text-right">
                {formatTime(currentTime)}
              </span>

              <div className="flex-1 relative">
                {/* Glow track */}
                <div
                  className="absolute inset-0 rounded-full opacity-20 blur-sm"
                  style={{
                    background: isPlaying
                      ? "linear-gradient(to right, #fff, transparent)"
                      : "transparent",
                  }}
                />

                <input
                  type="range"
                  min={0}
                  max={duration || 0}
                  value={currentTime}
                  onChange={handleSeek}
                  className="w-full custom-range relative z-10"
                  style={{
                    background: `linear-gradient(
                        to right,
                        #fff ${progress}%,
                        #4d4d4d ${progress}%
                      )`,
                  }}
                />
              </div>

              <span className="text-[10px] text-neutral-400 w-10">
                {formatTime(duration)}
              </span>
            </div>
          </div>

          {/* Right */}
          <div className="flex items-center justify-center gap-3">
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
            {/* Close button desktop */}
            <button onClick={handleClose} className="hidden md:block">
              <X size={18} className="text-neutral-400 hover:text-white" />
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
