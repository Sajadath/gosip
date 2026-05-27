import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getUploadedFilePath } from "@/app/api/local/localHelper";

function getMimeType(ext: string) {
  const map: Record<string, string> = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
    ".txt": "text/plain",
    ".json": "application/json",
    ".csv": "text/csv",
    ".mp4": "video/mp4",
    ".mp3": "audio/mpeg",
    ".zip": "application/zip",
  };
  return map[ext.toLowerCase()] || "application/octet-stream";
}

async function serveFile(
  filePath: string,
  request: NextRequest,
  filename: string,
) {
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: "file not found" }, { status: 404 });
  }

  const stat = await fs.promises.stat(filePath);
  const fileSize = stat.size;
  const ext = path.extname(filename);
  const mime = getMimeType(ext);
  const range = request.headers.get("range");

  // Handle range requests for video/audio streaming
  if (range && !mime.startsWith("image/")) {
    const parts = range.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    const chunkSize = end - start + 1;
    const stream = fs.createReadStream(filePath, { start, end });

    return new Response(stream as unknown as BodyInit, {
      status: 206,
      headers: {
        "Content-Type": mime,
        "Content-Length": String(chunkSize),
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=31536000",
      },
    });
  }

  // For images and non-range requests, return full file
  const buffer = await fs.promises.readFile(filePath);

  // Add image optimization headers
  const headers: HeadersInit = {
    "Content-Type": mime,
    "Content-Length": String(fileSize),
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
  };

  // Add ETag for better caching
  const etag = `"${fileSize}-${stat.mtimeMs}"`;
  headers["ETag"] = etag;

  // Check If-None-Match header
  const ifNoneMatch = request.headers.get("if-none-match");
  if (ifNoneMatch === etag) {
    return new Response(null, { status: 304, headers });
  }

  return new Response(buffer, {
    status: 200,
    headers,
  });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ filename: string }> | { filename: string } },
) {
  try {
    // Await params if it's a Promise (Next.js 15+)
    const resolvedParams = await params;
    const { filename } = resolvedParams;

    // Get pv from query param (optional)
    const searchParams = request.nextUrl.searchParams;
    const pv = searchParams.get("pv") === "true";

    // Get image optimization params if present
    const width = searchParams.get("w");
    const quality = searchParams.get("q");

    if (!filename) {
      return NextResponse.json(
        { error: "File name parameter is required" },
        { status: 400 },
      );
    }

    // Sanitize filename to prevent path traversal
    const sanitizedName = path.basename(filename);
    const filePath = getUploadedFilePath(sanitizedName, pv);

    // Handle image optimization for Next.js Image component
    if (width || quality) {
      // For image optimization, you might want to add resize logic here
      // Using sharp or similar library
      const ext = path.extname(sanitizedName).toLowerCase();
      const isImage = [".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(ext);

      if (isImage && (width || quality)) {
        // You can implement image optimization here
        // Example: return optimized image with sharp
        // For now, just serve the original
        return await serveFile(filePath, request, sanitizedName);
      }
    }

    return await serveFile(filePath, request, sanitizedName);
  } catch (error) {
    console.error("Error in file API:", error);
    return NextResponse.json(
      { error: "Failed to fetch file" },
      { status: 500 },
    );
  }
}

// Optional: Add HEAD method for checking file existence
export async function HEAD(
  request: NextRequest,
  { params }: { params: Promise<{ filename: string }> | { filename: string } },
) {
  try {
    const resolvedParams = await params;
    const { filename } = resolvedParams;
    const searchParams = request.nextUrl.searchParams;
    const pv = searchParams.get("pv") === "true";
    const sanitizedName = path.basename(filename);
    const filePath = getUploadedFilePath(sanitizedName, pv);

    if (!fs.existsSync(filePath)) {
      return new NextResponse(null, { status: 404 });
    }

    const stat = await fs.promises.stat(filePath);
    const ext = path.extname(sanitizedName);
    const mime = getMimeType(ext);

    return new NextResponse(null, {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Content-Length": String(stat.size),
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new NextResponse(null, { status: 500 });
  }
}
