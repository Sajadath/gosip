import mime from "mime";
import { createReadStream, promises as fs } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import sharp from "sharp";
import { HttpError } from "./http";

const INLINE_TYPES = /^(image\/|video\/|audio\/|application\/pdf$|text\/plain$)/;
const RESIZABLE_IMAGE_TYPES = /^image\/(jpeg|png|webp|avif|tiff|heif|heic)$/i;
const ALLOWED_THUMB_WIDTHS = [160, 240, 480, 680, 960];

function pickThumbWidth(raw: string | null): number | null {
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  for (const w of ALLOWED_THUMB_WIDTHS) {
    if (parsed <= w) return w;
  }
  return ALLOWED_THUMB_WIDTHS[ALLOWED_THUMB_WIDTHS.length - 1];
}

function contentDisposition(type: "inline" | "attachment", fileName: string) {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "");
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

function parseRange(header: string, size: number): { start: number; end: number } | null | "invalid" {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  let start: number;
  let end: number;
  if (rawStart === "") {
    if (rawEnd === "") return "invalid";
    start = Math.max(0, size - Number(rawEnd));
    end = size - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd === "" ? size - 1 : Math.min(Number(rawEnd), size - 1);
  }
  if (start > end || start >= size) return "invalid";
  return { start, end };
}

/** Serves an uploaded file with Range, ETag, optional authenticated sharp WebP thumbnailing, and hardened headers. */
export async function serveUpload(
  request: Request,
  uploadsDir: string,
  rawName: string,
  { headOnly = false, privateCache = true } = {},
): Promise<Response> {
  const name = path.basename(rawName);
  if (!name || name.startsWith(".")) throw new HttpError(400, "Invalid file name");
  const filePath = path.join(uploadsDir, name);

  const stat = await fs.stat(filePath).catch(() => null);
  if (!stat?.isFile()) throw new HttpError(404, "File not found");

  const url = new URL(request.url);
  const type = mime.getType(name) ?? "application/octet-stream";
  const download = url.searchParams.has("download");
  const label = url.searchParams.get("name")?.slice(0, 200) || name;
  const thumbWidth = !download && RESIZABLE_IMAGE_TYPES.test(type) ? pickThumbWidth(url.searchParams.get("w")) : null;

  // Serve crisp, fast, authenticated WebP thumbnails for chat bubbles & media grids
  if (thumbWidth) {
    const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}-w${thumbWidth}"`;
    const thumbHeaders = new Headers({
      "Content-Type": "image/webp",
      ETag: etag,
      "Last-Modified": stat.mtime.toUTCString(),
      "Cache-Control": `${privateCache ? "private" : "public"}, max-age=31536000, immutable`,
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Content-Disposition": contentDisposition("inline", label),
    });

    if (request.headers.get("if-none-match") === etag) {
      return new Response(null, { status: 304, headers: thumbHeaders });
    }

    try {
      const buffer = await sharp(filePath)
        .rotate()
        .resize({ width: thumbWidth, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();

      thumbHeaders.set("Content-Length", String(buffer.byteLength));
      if (headOnly) return new Response(null, { status: 200, headers: thumbHeaders });
      return new Response(new Uint8Array(buffer), { status: 200, headers: thumbHeaders });
    } catch {
      // If sharp cannot decode an edge-case image, gracefully fall back to streaming the original file below.
    }
  }

  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;

  const headers = new Headers({
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    ETag: etag,
    "Last-Modified": stat.mtime.toUTCString(),
    "Cache-Control": `${privateCache ? "private" : "public"}, max-age=31536000, immutable`,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Disposition": contentDisposition(
      download || !INLINE_TYPES.test(type) ? "attachment" : "inline",
      label,
    ),
  });

  if (request.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers });
  }

  const rangeHeader = request.headers.get("range");
  const range = rangeHeader ? parseRange(rangeHeader, stat.size) : null;

  if (range === "invalid") {
    headers.set("Content-Range", `bytes */${stat.size}`);
    return new Response(null, { status: 416, headers });
  }

  const start = range?.start ?? 0;
  const end = range?.end ?? stat.size - 1;
  headers.set("Content-Length", String(stat.size === 0 ? 0 : end - start + 1));
  if (range) headers.set("Content-Range", `bytes ${start}-${end}/${stat.size}`);

  const status = range ? 206 : 200;
  if (headOnly || stat.size === 0) return new Response(null, { status, headers });

  const stream = createReadStream(filePath, { start, end });
  request.signal.addEventListener("abort", () => stream.destroy(), { once: true });
  return new Response(Readable.toWeb(stream) as ReadableStream, { status, headers });
}
