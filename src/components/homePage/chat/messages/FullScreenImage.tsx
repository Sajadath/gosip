"use client";

import { TransformWrapper, TransformComponent } from "react-zoom-pan-pinch";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect } from "react";

type FullscreenImageProps = {
  src: string;
  alt?: string;
  open: boolean;
  onClose: () => void;
  fileName?: string;
};

export default function FullscreenImage({
  src,
  alt = "",
  open,
  onClose,
  fileName,
}: FullscreenImageProps) {
  useEffect(() => {
    const handleEscapeClose = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleEscapeClose);
    return () => window.removeEventListener("keydown", handleEscapeClose);
  }, [onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[9999] bg-black/90 backdrop-blur-sm"
          onClick={onClose}
        >
          {/* Header */}
          <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between p-4">
            <div className="text-white/80 text-sm truncate">{fileName}</div>

            <button
              onClick={onClose}
              className="h-10 w-10 rounded-full bg-white/10 text-white hover:bg-white/20 transition"
            >
              ✕
            </button>
          </div>

          {/* Content */}
          <div
            className="flex h-full w-full items-center justify-center overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <TransformWrapper
              initialScale={1}
              minScale={1}
              maxScale={8}
              centerOnInit
              doubleClick={{ mode: "zoomIn" }}
              wheel={{ step: 0.15 }}
              pinch={{ step: 5 }}
            >
              {({ zoomIn, zoomOut, resetTransform }) => (
                <>
                  {/* Controls */}
                  <div className="absolute bottom-6 left-1/2 z-20 flex -translate-x-1/2 gap-2 rounded-full bg-black/50 p-2 backdrop-blur-md">
                    <button
                      onClick={() => zoomOut(1)}
                      className="h-10 w-10 rounded-full bg-white/10 text-white hover:bg-white/20"
                    >
                      −
                    </button>

                    <button
                      onClick={() => resetTransform()}
                      className="rounded-full bg-white/10 px-4 text-sm text-white hover:bg-white/20"
                    >
                      Reset
                    </button>

                    <button
                      onClick={() => zoomIn(1)}
                      className="h-10 w-10 rounded-full bg-white/10 text-white hover:bg-white/20"
                    >
                      +
                    </button>
                  </div>

                  {/* Image */}
                  <TransformComponent
                    wrapperClass="!w-full !h-full"
                    contentClass="flex items-center justify-center w-full h-full"
                  >
                    <img
                      src={src}
                      alt={alt}
                      draggable={false}
                      className="
                        max-h-[90vh]
                        max-w-[90vw]
                        object-contain
                        select-none
                        pointer-events-none
                      "
                    />
                  </TransformComponent>
                </>
              )}
            </TransformWrapper>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
