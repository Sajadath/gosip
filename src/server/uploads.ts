import busboy from "busboy";
import { createWriteStream, promises as fs } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeWebReadableStream } from "node:stream/web";
import { LIMITS } from "@/shared/chat";
import { createId } from "@/shared/id";
import { HttpError } from "./http";

export interface ReceivedUpload {
  fields: Record<string, string>;
  file: {
    diskName: string;
    filePath: string;
    originalName: string;
    mime: string;
    size: number;
  };
}

function displayName(raw: string | undefined) {
  const name = (raw ?? "").replace(/[\\/\u0000-\u001f]/g, "").trim();
  return name.slice(-200) || "file";
}

/** Disk names are ascii-only and collision-free; the original name is kept separately for display. */
function diskNameFor(originalName: string) {
  const parsed = path.parse(originalName);
  const base =
    parsed.name
      .normalize("NFKD")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "file";
  const ext = parsed.ext.toLowerCase().replace(/[^.a-z0-9]/g, "").slice(0, 10);
  return `${Date.now().toString(36)}-${createId(6)}-${base}${ext}`;
}

/**
 * Streams a multipart upload straight to disk instead of buffering it in memory,
 * so a 500MB upload costs a few KB of RAM rather than 500MB.
 * Text fields must precede the file part (FormData preserves append order).
 */
export async function receiveUpload(request: Request, uploadsDir: string): Promise<ReceivedUpload> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data")) {
    throw new HttpError(415, "Expected a multipart/form-data upload");
  }
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > LIMITS.maxUploadBytes + 1024 * 1024) {
    throw new HttpError(413, "File is too large (max 500 MB)");
  }
  if (!request.body) throw new HttpError(400, "Upload body is empty");

  await fs.mkdir(uploadsDir, { recursive: true });

  const fields: Record<string, string> = {};
  let file: ReceivedUpload["file"] | undefined;
  let writing: Promise<void> | undefined;
  let truncated = false;

  const parser = busboy({
    headers: { "content-type": contentType },
    defParamCharset: "utf8",
    limits: { files: 1, fields: 12, fieldSize: 64 * 1024, fileSize: LIMITS.maxUploadBytes },
  });

  const source = Readable.fromWeb(request.body as unknown as NodeWebReadableStream);
  const onAbort = () => source.destroy(new HttpError(499, "Upload cancelled"));
  request.signal.addEventListener("abort", onAbort, { once: true });

  try {
    await new Promise<void>((resolve, reject) => {
      parser.on("field", (name, value) => {
        fields[name] = value;
      });

      parser.on("file", (_field, stream, info) => {
        const originalName = displayName(info.filename);
        const diskName = diskNameFor(originalName);
        const filePath = path.join(uploadsDir, diskName);
        const current = { diskName, filePath, originalName, mime: info.mimeType, size: 0 };
        file = current;

        stream.on("data", (chunk: Buffer) => {
          current.size += chunk.length;
        });
        stream.on("limit", () => {
          truncated = true;
        });
        writing = pipeline(stream, createWriteStream(filePath));
        writing.catch(reject);
      });

      parser.on("close", () => {
        Promise.resolve(writing).then(() => resolve(), reject);
      });
      parser.on("error", reject);
      source.on("error", reject);
      source.pipe(parser);
    });
  } catch (error) {
    if (file) await fs.rm(file.filePath, { force: true });
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "Upload was interrupted");
  } finally {
    request.signal.removeEventListener("abort", onAbort);
  }

  if (!file) throw new HttpError(400, "No file was attached");
  if (truncated) {
    await fs.rm(file.filePath, { force: true });
    throw new HttpError(413, "File is too large (max 500 MB)");
  }

  return { fields, file };
}
