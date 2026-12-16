import busboy from "busboy";
import { promises as fs } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import type { ReadableStream as NodeWebReadableStream } from "node:stream/web";
import { LIMITS } from "@/shared/chat";
import { createId } from "@/shared/id";
import { AVATARS_DIR } from "./config";
import { HttpError } from "./http";

const ALLOWED_INPUT_MIME = /^image\/(jpeg|jpg|png|webp|gif|avif|heic|heif)$/i;

/**
 * Receives an avatar image upload (max 5 MB), validates & strips EXIF metadata via sharp,
 * and writes a normalized 256×256 WebP avatar into AVATARS_DIR.
 */
export async function receiveAndSaveAvatar(request: Request, prefix: "u" | "g"): Promise<string> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data")) {
    throw new HttpError(415, "Expected multipart/form-data upload");
  }
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > LIMITS.maxAvatarBytes + 256 * 1024) {
    throw new HttpError(413, "Avatar image must be 5 MB or smaller");
  }
  if (!request.body) throw new HttpError(400, "Upload body is empty");

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  let mimeType = "";
  let truncated = false;
  let receivedFile = false;

  const parser = busboy({
    headers: { "content-type": contentType },
    limits: { files: 1, fields: 4, fileSize: LIMITS.maxAvatarBytes },
  });

  const source = Readable.fromWeb(request.body as unknown as NodeWebReadableStream);
  const onAbort = () => source.destroy(new HttpError(499, "Upload cancelled"));
  request.signal.addEventListener("abort", onAbort, { once: true });

  try {
    await new Promise<void>((resolve, reject) => {
      parser.on("file", (_field, stream, info) => {
        receivedFile = true;
        mimeType = info.mimeType || "";
        stream.on("data", (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes <= LIMITS.maxAvatarBytes) chunks.push(chunk);
        });
        stream.on("limit", () => {
          truncated = true;
        });
      });
      parser.on("close", resolve);
      parser.on("error", reject);
      source.on("error", reject);
      source.pipe(parser);
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "Avatar upload interrupted");
  } finally {
    request.signal.removeEventListener("abort", onAbort);
  }

  if (!receivedFile || chunks.length === 0) {
    throw new HttpError(400, "Please choose an image file");
  }
  if (truncated) {
    throw new HttpError(413, "Avatar image must be 5 MB or smaller");
  }
  if (mimeType && !ALLOWED_INPUT_MIME.test(mimeType)) {
    throw new HttpError(400, "Only JPG, PNG, WebP, GIF, or AVIF images are supported");
  }

  const rawBuffer = Buffer.concat(chunks);
  let output: Buffer;
  try {
    const { default: sharp } = await import("sharp");
    output = await sharp(rawBuffer, { animated: false })
      .rotate()
      .resize(256, 256, { fit: "cover", position: "attention" })
      .webp({ quality: 84 })
      .toBuffer();
  } catch {
    throw new HttpError(400, "Could not decode that image file");
  }

  await fs.mkdir(AVATARS_DIR, { recursive: true });
  const fileName = `${prefix}-${Date.now().toString(36)}-${createId(8)}.webp`;
  await fs.writeFile(path.join(AVATARS_DIR, fileName), output);
  return fileName;
}

export async function deleteAvatarFile(avatarPath: string | null | undefined): Promise<void> {
  if (!avatarPath) return;
  const safe = path.basename(avatarPath);
  if (!safe || safe.startsWith(".")) return;
  await fs.rm(path.join(AVATARS_DIR, safe), { force: true }).catch((error) => {
    console.warn("[avatars] failed to delete old avatar:", (error as Error).message);
  });
}
