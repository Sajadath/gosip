"use client";

import { ArrowDownToLine, Maximize, Minus, Plus, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch";
import { IconButton } from "@/components/ui/IconButton";
import { buttonClass } from "@/components/ui/Button";
import { formatFullDateTime } from "@/lib/format";
import { downloadUrl } from "../api";
import { useLightbox } from "../stores/lightbox";

export function Lightbox() {
  const image = useLightbox((state) => state.image);
  const close = useLightbox((state) => state.close);

  return (
    <Dialog.Root open={!!image} onOpenChange={(open) => !open && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[120] bg-black/92 data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-[121] flex flex-col overscroll-contain text-white outline-none [color-scheme:dark] data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out"
        >
          {image && (
            <TransformWrapper
              initialScale={1}
              minScale={1}
              maxScale={8}
              centerOnInit
              doubleClick={{ mode: "toggle", step: 2 }}
              wheel={{ step: 0.15 }}
            >
              {({ zoomIn, zoomOut, resetTransform }) => (
                <>
                  <div className="relative z-10 flex items-center gap-3 bg-gradient-to-b from-black/75 to-transparent px-3 pb-6 pt-[max(env(safe-area-inset-top),0.75rem)] sm:px-5">
                    <div className="min-w-0 flex-1">
                      <Dialog.Title className="truncate text-sm font-semibold text-white" dir="auto">
                        {image.sender ?? image.fileName}
                      </Dialog.Title>
                      <p className="truncate text-xs text-white/70">
                        {image.createdAt ? formatFullDateTime(image.createdAt) : image.fileName}
                      </p>
                    </div>
                    <a
                      href={downloadUrl(image.src, image.fileName)}
                      download={image.fileName}
                      aria-label="Download image"
                      className={buttonClass({ variant: "ghost", size: "icon", className: "text-white/85 hover:bg-white/10 hover:text-white" })}
                    >
                      <ArrowDownToLine aria-hidden="true" />
                    </a>
                    <Dialog.Close asChild>
                      <IconButton
                        label="Close"
                        className="text-white/85 hover:bg-white/10 hover:text-white"
                        tooltipSide="bottom"
                      >
                        <X aria-hidden="true" />
                      </IconButton>
                    </Dialog.Close>
                  </div>

                  <div
                    className="absolute inset-0"
                    onClick={(event) => {
                      if ((event.target as HTMLElement).tagName !== "IMG") close();
                    }}
                  >
                    <TransformComponent wrapperClass="!size-full" contentClass="!size-full flex items-center justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={image.src}
                        alt={image.fileName}
                        draggable={false}
                        className="max-h-[88dvh] max-w-[94vw] animate-pop-in select-none rounded-lg object-contain shadow-2xl"
                      />
                    </TransformComponent>
                  </div>

                  <div className="pointer-events-none relative z-10 mt-auto flex flex-col items-center gap-3 bg-gradient-to-t from-black/75 to-transparent px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-8">
                    {image.caption && (
                      <p className="pointer-events-auto line-clamp-3 max-w-xl text-center text-sm text-white/90" dir="auto">
                        {image.caption}
                      </p>
                    )}
                    <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/15 bg-black/60 p-1">
                      <IconButton
                        label="Zoom out"
                        size="icon-sm"
                        className="text-white hover:bg-white/15 hover:text-white"
                        onClick={() => zoomOut()}
                      >
                        <Minus aria-hidden="true" />
                      </IconButton>
                      <IconButton
                        label="Reset zoom"
                        size="icon-sm"
                        className="text-white hover:bg-white/15 hover:text-white"
                        onClick={() => resetTransform()}
                      >
                        <Maximize aria-hidden="true" />
                      </IconButton>
                      <IconButton
                        label="Zoom in"
                        size="icon-sm"
                        className="text-white hover:bg-white/15 hover:text-white"
                        onClick={() => zoomIn()}
                      >
                        <Plus aria-hidden="true" />
                      </IconButton>
                    </div>
                  </div>
                </>
              )}
            </TransformWrapper>
          )}
          {!image && <Dialog.Title className="sr-only">Image viewer</Dialog.Title>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
