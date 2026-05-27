"use client";

import { useState } from "react";
import { Play, Clock3, Video } from "lucide-react";

type Props = {
  src: string;
};

export default function ChatVideoPlayer({ src }: Props) {
  const [started, setStarted] = useState(false);

  return (
    <div className="overflow-hidden rounded-3xl border border-neutral-800 bg-black shadow-2xl">
      <div className="relative h-70 w-60 md:w-96 bg-black">
        {!started ? (
          <>
            {/* thumbnail */}
            <video className="h-full w-full object-cover" preload="none" />

            {/* overlays */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/30" />

            {/* play button */}
            <button
              onClick={() => setStarted(true)}
              className="group absolute inset-0 flex items-center justify-center"
            >
              {/* animated glow */}
              <div className="absolute h-36 w-36 rounded-full bg-white/10 blur-3xl transition-all duration-500 group-hover:scale-125 group-hover:bg-white/20" />

              {/* glass circle */}
              <div className="relative flex h-24 w-24 items-center justify-center rounded-full border border-white/20 bg-white/10 backdrop-blur-2xl transition-all duration-300 group-hover:scale-110 group-hover:bg-white/20">
                {/* inner circle */}
                <div className="flex h-18 w-18 items-center justify-center rounded-full bg-white text-black shadow-2xl">
                  <Play className="ml-1 h-8 w-8 fill-black" />
                </div>
              </div>
            </button>

            {/* top badge */}
            <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full border border-white/10 bg-black/40 px-3 py-1.5 backdrop-blur-xl">
              <Video className="h-3.5 w-3.5 text-white/80" />
              <span className="text-xs font-medium text-white/90">
                Video message
              </span>
            </div>

            {/* bottom fade */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/70 to-transparent" />
          </>
        ) : (
          <video
            className="h-full w-full object-contain"
            src={src}
            controls
            autoPlay
            preload="metadata"
            playsInline
          />
        )}
      </div>
    </div>
  );
}
