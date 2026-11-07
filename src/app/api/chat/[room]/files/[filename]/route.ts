import type { NextRequest } from "next/server";
import { roomPaths } from "@/server/config";
import { handler, resolveRoom } from "@/server/http";
import { serveUpload } from "@/server/files";

type Context = { params: Promise<{ room: string; filename: string }> };

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

async function serve(request: NextRequest, { params }: Context, headOnly: boolean) {
  const room = await resolveRoom(params);
  const { filename } = await params;
  return serveUpload(request, roomPaths(room).uploadsDir, safeDecode(filename), { headOnly });
}

export const GET = handler((request: NextRequest, context: Context) => serve(request, context, false));
export const HEAD = handler((request: NextRequest, context: Context) => serve(request, context, true));
