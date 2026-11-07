import type { AttachmentKind } from "@/shared/chat";

export interface MediaInfo {
  width?: number;
  height?: number;
  duration?: number;
  placeholder?: string;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  return Promise.race([promise, new Promise<undefined>((resolve) => setTimeout(resolve, ms))]);
}

async function probeImage(filePath: string): Promise<MediaInfo> {
  const { default: sharp } = await import("sharp");
  const meta = await sharp(filePath).metadata();
  const rotated = (meta.orientation ?? 1) >= 5;
  const width = rotated ? meta.height : meta.width;
  const height = rotated ? meta.width : meta.height;

  const tiny = await sharp(filePath, { animated: false })
    .rotate()
    .resize(24, 24, { fit: "inside" })
    .webp({ quality: 40 })
    .toBuffer();

  return { width, height, placeholder: `data:image/webp;base64,${tiny.toString("base64")}` };
}

async function probeTimed(filePath: string): Promise<MediaInfo> {
  const { parseFile } = await import("music-metadata");
  const { format } = await parseFile(filePath, { duration: true, skipCovers: true });
  return { duration: format.duration ? Math.round(format.duration * 10) / 10 : undefined };
}

/** Best-effort metadata so the UI can reserve exact space and show durations up front. */
export async function probeMedia(filePath: string, kind: AttachmentKind): Promise<MediaInfo> {
  try {
    if (kind === "image") return (await withTimeout(probeImage(filePath), 8_000)) ?? {};
    if (kind === "audio" || kind === "video") return (await withTimeout(probeTimed(filePath), 8_000)) ?? {};
  } catch (error) {
    console.warn("[media] could not read metadata:", (error as Error).message);
  }
  return {};
}
