import type { NextRequest } from "next/server";
import { joinStreamSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { handler, json, readJson } from "@/server/http";
import { requireRoomAccess } from "@/server/rooms";
import { leaveRoomStream } from "@/server/streams";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  const access = await requireRoomAccess(roomId, user.id);

  const { streamId, peerId } = joinStreamSchema.parse(await readJson(request));
  leaveRoomStream(access.room.id, streamId, user, peerId);
  return json({ ok: true });
});
