"use client";

import { Check, Minus, Plus, RotateCw, X } from "lucide-react";
import { Dialog as RadixDialog } from "radix-ui";
import { useCallback, useEffect, useMemo, useState } from "react";
import Cropper, { type Area, type Point } from "react-easy-crop";
import { Button } from "./Button";
import { IconButton } from "./IconButton";
import { Spinner } from "./Spinner";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.addEventListener("load", () => resolve(img));
    img.addEventListener("error", (err) => reject(err));
    img.src = src;
  });
}

function getRadianAngle(deg: number) {
  return (deg * Math.PI) / 180;
}

function rotatedBounds(width: number, height: number, rotation: number) {
  const rad = getRadianAngle(rotation);
  return {
    width: Math.abs(Math.cos(rad) * width) + Math.abs(Math.sin(rad) * height),
    height: Math.abs(Math.sin(rad) * width) + Math.abs(Math.cos(rad) * height),
  };
}

async function renderCroppedAvatarFile(
  imageSrc: string,
  pixelCrop: Area,
  rotation: number,
  fileName: string,
): Promise<File> {
  const image = await loadImage(imageSrc);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  const { width: bBoxWidth, height: bBoxHeight } = rotatedBounds(image.width, image.height, rotation);
  canvas.width = Math.round(bBoxWidth);
  canvas.height = Math.round(bBoxHeight);

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(getRadianAngle(rotation));
  ctx.translate(-image.width / 2, -image.height / 2);
  ctx.drawImage(image, 0, 0);

  const outputSize = 512;
  const outCanvas = document.createElement("canvas");
  outCanvas.width = outputSize;
  outCanvas.height = outputSize;
  const outCtx = outCanvas.getContext("2d");
  if (!outCtx) throw new Error("Output canvas context unavailable");

  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = "high";
  outCtx.drawImage(
    canvas,
    Math.round(pixelCrop.x),
    Math.round(pixelCrop.y),
    Math.round(pixelCrop.width),
    Math.round(pixelCrop.height),
    0,
    0,
    outputSize,
    outputSize,
  );

  const toBlob = (mime: string, quality: number) =>
    new Promise<Blob | null>((resolve) => outCanvas.toBlob(resolve, mime, quality));

  let blob = await toBlob("image/webp", 0.9);
  let ext = "webp";
  if (!blob || blob.type !== "image/webp") {
    blob = await toBlob("image/jpeg", 0.92);
    ext = "jpg";
  }
  if (!blob) throw new Error("Could not encode cropped image");

  const baseName = fileName.replace(/\.[^.]+$/, "") || "avatar";
  return new File([blob], `${baseName}.${ext}`, { type: blob.type });
}

export function AvatarCropDialog({
  file,
  title = "Crop profile photo",
  onCancel,
  onConfirm,
}: {
  file: File | null;
  title?: string;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void | Promise<void>;
}) {
  const [prevFile, setPrevFile] = useState<File | null>(null);
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [applying, setApplying] = useState(false);

  if (file !== prevFile) {
    setPrevFile(file);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setRotation(0);
    setCroppedAreaPixels(null);
  }

  const imageUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  useEffect(() => {
    if (!imageUrl) return;
    return () => URL.revokeObjectURL(imageUrl);
  }, [imageUrl]);

  const onCropComplete = useCallback((_: Area, pixels: Area) => {
    setCroppedAreaPixels(pixels);
  }, []);

  const handleConfirm = async () => {
    if (!imageUrl || !file || !croppedAreaPixels || applying) return;
    setApplying(true);
    try {
      const cropped = await renderCroppedAvatarFile(imageUrl, croppedAreaPixels, rotation, file.name);
      await onConfirm(cropped);
    } finally {
      setApplying(false);
    }
  };

  return (
    <RadixDialog.Root open={!!file} onOpenChange={(open) => !open && !applying && onCancel()}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-[130] bg-scrim backdrop-blur-[4px] data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
        <RadixDialog.Content
          aria-describedby={undefined}
          className="tg-island fixed left-1/2 top-1/2 z-[131] flex w-[calc(100vw-1.5rem)] max-w-[430px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[24px] p-4 outline-none data-[state=open]:animate-pop-in data-[state=closed]:animate-pop-out"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <RadixDialog.Title className="text-sm font-semibold text-ink">{title}</RadixDialog.Title>
              <p className="text-[11px] text-subtle">Drag and zoom to position inside the circle border</p>
            </div>
            <IconButton label="Cancel" size="icon-sm" tooltip={false} disabled={applying} onClick={onCancel}>
              <X aria-hidden="true" />
            </IconButton>
          </div>

          <div className="relative h-[300px] w-full overflow-hidden rounded-[18px] bg-[#0b0a10] ring-1 ring-inset ring-line">
            {imageUrl && (
              <Cropper
                image={imageUrl}
                crop={crop}
                zoom={zoom}
                rotation={rotation}
                aspect={1}
                cropShape="round"
                showGrid={false}
                minZoom={1}
                maxZoom={3.5}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={onCropComplete}
                style={{
                  cropAreaStyle: {
                    border: "2px solid rgba(255, 255, 255, 0.9)",
                    boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.62)",
                  },
                }}
              />
            )}
          </div>

          <div className="mt-3.5 flex items-center gap-2.5 rounded-full bg-input-pill px-3 py-1.5">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(1, Math.round((z - 0.15) * 100) / 100))}
              className="flex size-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink"
            >
              <Minus className="size-3.5" aria-hidden="true" />
            </button>
            <input
              type="range"
              min={1}
              max={3.5}
              step={0.02}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              aria-label="Zoom photo"
              className="flex-1 cursor-pointer accent-[var(--accent)]"
            />
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(3.5, Math.round((z + 0.15) * 100) / 100))}
              className="flex size-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink"
            >
              <Plus className="size-3.5" aria-hidden="true" />
            </button>
            <span className="h-4 w-px bg-line" aria-hidden="true" />
            <button
              type="button"
              aria-label="Rotate 90 degrees"
              title="Rotate 90°"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="flex size-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink"
            >
              <RotateCw className="size-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="ghost" disabled={applying} onClick={onCancel}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={applying || !croppedAreaPixels}
              onClick={() => void handleConfirm()}
            >
              {applying ? (
                <Spinner className="size-4" />
              ) : (
                <>
                  <Check className="size-4" aria-hidden="true" /> Save photo
                </>
              )}
            </Button>
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
