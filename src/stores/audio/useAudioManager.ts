import { create } from "zustand";

interface PlayingAudio {
  fileName: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  togglePlay: () => void;
  pause: () => void;
  handleSeek: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleVolumeChange: (vol: number) => void;
}

interface AudioStore {
  volume: number;
  setVolume: (value: number) => void;

  showGlobalAudioLayer: boolean;
  setShowGlobalAudioLayer: (open: boolean) => void;

  playingAudio: PlayingAudio;
  setGlobalPlayingAudio: (audioInfos: PlayingAudio) => void;
}

export const useAudioManager = create<AudioStore>((set) => ({
  volume: 1,
  setVolume: (value) => set({ volume: value }),

  showGlobalAudioLayer: false,
  setShowGlobalAudioLayer: (open: boolean) =>
    set({ showGlobalAudioLayer: open }),

  playingAudio: {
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
  },

  setGlobalPlayingAudio: (audioInfos: PlayingAudio) =>
    set({ playingAudio: audioInfos }),
}));
