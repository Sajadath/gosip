import type { NextRequest } from "next/server";
import { requireAuth } from "@/server/auth";
import { roomPaths } from "@/server/config";
import { serveUpload } from "@/server/files";
import { handler } from "@/server/http";
import { requireRoomAccess } from "@/server/rooms";

type Context = { params: Promise<{ room: string; filename: string }> };

export const GET = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId, filename } = await params;
  const access = await requireRoomAccess(roomId, user.id);
  return serveUpload(request, roomPaths(access.room.id).uploadsDir, filename, { privateCache: true });
});

export const HEAD = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId, filename } = await params;
  const access = await requireRoomAccess(roomId, user.id);
  return serveUpload(request, roomPaths(access.room.id).uploadsDir, filename, { headOnly: true, privateCache: true });
});
