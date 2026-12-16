import type { NextRequest } from "next/server";
import { startStreamSchema, stopStreamSchema, updateStreamSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { handler, HttpError, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { requireRoomAccess } from "@/server/rooms";
import { startRoomStream, stopRoomStream, updateRoomStream } from "@/server/streams";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  const access = await requireRoomAccess(roomId, user.id);
  if (access.room.kind === "saved") {
    throw new HttpError(400, "Live streaming is available in groups and direct chats");
  }
  enforceRateLimit(`stream-start:${user.id}`, 10, 60_000);

  const input = startStreamSchema.parse(await readJson(request));
  const result = await startRoomStream({
    roomId: access.room.id,
    host: user,
    hostPeerId: input.peerId,
    title: input.title,
    hasAudio: input.hasAudio,
  });
  return json(result, { status: 201 });
});

export const PATCH = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  const access = await requireRoomAccess(roomId, user.id);

  const input = updateStreamSchema.parse(await readJson(request));
  const stream = await updateRoomStream(access.room.id, input.streamId, user.id, {
    title: input.title,
    hasAudio: input.hasAudio,
  });
  return json({ stream });
});

export const DELETE = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  const access = await requireRoomAccess(roomId, user.id);

  const input = stopStreamSchema.parse(await readJson(request));
  await stopRoomStream(access.room.id, input.streamId, user.id, access.role);
  return json({ ok: true });
});
