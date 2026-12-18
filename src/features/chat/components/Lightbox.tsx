"use client";

import { ArrowDownToLine, Maximize, Minus, Plus, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch";
import { buttonClass } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { formatFullDateTime } from "@/lib/format";
import { downloadUrl } from "../api";
import { useLightbox } from "../stores/lightbox";

const DRAG_THRESHOLD_PX = 6;
const MAX_TAP_MS = 380;
const MEDIA_HIT_PADDING_PX = 10;

export function Lightbox() {
  const image = useLightbox((state) => state.image);
  const close = useLightbox((state) => state.close);
  const [scale, setScale] = useState(1);

  const imgRef = useRef<HTMLImageElement>(null);
  const scaleRef = useRef(1);

  // Track pointer gesture so ONLY an intentional tap strictly on the dark backdrop outside the image closes the lightbox.
  const backdropPress = useRef<{ x: number; y: number; time: number; valid: boolean } | null>(null);

  useEffect(() => {
    scaleRef.current = 1;
    backdropPress.current = null;
  }, [image?.src]);

  const isInsideUi = (target: EventTarget | null) =>
    target instanceof Element && !!target.closest("[data-lightbox-ui]");

  // react-zoom-pan-pinch forces `pointer-events: none` on `<img>`, so event.target falls through to the wrapper.
  // Checking the live transformed getBoundingClientRect() of the <img> guarantees clicking ANYWHERE on the image NEVER closes it.
  const isPointInsideMedia = (clientX: number, clientY: number) => {
    const img = imgRef.current;
    if (!img) return true;
    const rect = img.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return true;
    return (
      clientX >= rect.left - MEDIA_HIT_PADDING_PX &&
      clientX <= rect.right + MEDIA_HIT_PADDING_PX &&
      clientY >= rect.top - MEDIA_HIT_PADDING_PX &&
      clientY <= rect.bottom + MEDIA_HIT_PADDING_PX
    );
  };

  return (
    <Dialog.Root
      open={!!image}
      onOpenChange={(open) => {
        if (!open) {
          setScale(1);
          scaleRef.current = 1;
          close();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[120] bg-black/92 backdrop-blur-sm data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
        <Dialog.Content
          aria-describedby={undefined}
          onInteractOutside={(event) => event.preventDefault()}
          className="fixed inset-0 z-[121] flex flex-col overscroll-contain text-white outline-none [color-scheme:dark] data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out"
        >
          {image && (
            <TransformWrapper
              key={image.src}
              initialScale={1}
              minScale={1}
              maxScale={8}
              centerOnInit
              doubleClick={{ mode: "toggle", step: 2 }}
              wheel={{ step: 0.15 }}
              onTransform={(_ref, state) => {
                const rounded = Math.round(state.scale * 100) / 100;
                scaleRef.current = rounded;
                setScale(rounded);
              }}
            >
              {({ zoomIn, zoomOut, resetTransform }) => (
                <>
                  <div
                    data-lightbox-ui
                    className="relative z-10 flex items-center gap-3 bg-gradient-to-b from-black/80 to-transparent px-3 pb-6 pt-[max(env(safe-area-inset-top),0.75rem)] sm:px-5"
                  >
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
                      className={buttonClass({
                        variant: "ghost",
                        size: "icon",
                        className: "text-white/85 hover:bg-white/10 hover:text-white",
                      })}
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
                    onPointerDown={(event) => {
                      if (
                        !event.isPrimary ||
                        event.button !== 0 ||
                        scaleRef.current > 1.01 ||
                        isInsideUi(event.target) ||
                        isPointInsideMedia(event.clientX, event.clientY)
                      ) {
                        backdropPress.current = null;
                        return;
                      }
                      backdropPress.current = {
                        x: event.clientX,
                        y: event.clientY,
                        time: performance.now(),
                        valid: true,
                      };
                    }}
                    onPointerMove={(event) => {
                      const press = backdropPress.current;
                      if (!press?.valid) return;
                      if (
                        Math.abs(event.clientX - press.x) > DRAG_THRESHOLD_PX ||
                        Math.abs(event.clientY - press.y) > DRAG_THRESHOLD_PX
                      ) {
                        press.valid = false;
                      }
                    }}
                    onPointerCancel={() => {
                      backdropPress.current = null;
                    }}
                    onPointerUp={(event) => {
                      const press = backdropPress.current;
                      backdropPress.current = null;
                      if (!press?.valid) return;
                      if (performance.now() - press.time > MAX_TAP_MS) return;
                      if (scaleRef.current > 1.01) return;
                      if (isInsideUi(event.target) || isPointInsideMedia(event.clientX, event.clientY)) return;
                      close();
                    }}
                  >
                    <TransformComponent wrapperClass="!size-full" contentClass="!size-full flex items-center justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        ref={imgRef}
                        data-lightbox-media
                        src={image.src}
                        alt={image.fileName}
                        draggable={false}
                        className="max-h-[88dvh] max-w-[94vw] animate-pop-in cursor-grab select-none rounded-lg object-contain shadow-2xl active:cursor-grabbing"
                      />
                    </TransformComponent>
                  </div>

                  <div className="pointer-events-none relative z-10 mt-auto flex flex-col items-center gap-3 bg-gradient-to-t from-black/80 to-transparent px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-8">
                    {image.caption && (
                      <p
                        data-lightbox-ui
                        className="pointer-events-auto line-clamp-3 max-w-xl text-center text-sm text-white/90"
                        dir="auto"
                      >
                        {image.caption}
                      </p>
                    )}
                    <div
                      data-lightbox-ui
                      className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/15 bg-black/65 p-1 backdrop-blur-md"
                    >
                      <IconButton
                        label="Zoom out"
                        size="icon-sm"
                        className="text-white hover:bg-white/15 hover:text-white"
                        onClick={() => zoomOut()}
                      >
                        <Minus aria-hidden="true" />
                      </IconButton>
                      <span className="min-w-11 text-center text-[11px] font-medium tabular-nums text-white/80">
                        {Math.round(scale * 100)}%
                      </span>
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
