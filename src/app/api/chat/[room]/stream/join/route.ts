import type { NextRequest } from "next/server";
import { joinStreamSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { handler, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { requireRoomAccess } from "@/server/rooms";
import { joinRoomStream } from "@/server/streams";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  const access = await requireRoomAccess(roomId, user.id);
  enforceRateLimit(`stream-join:${user.id}`, 30, 60_000);

  const { streamId, peerId } = joinStreamSchema.parse(await readJson(request));
  const stream = joinRoomStream(access.room.id, streamId, user, peerId);
  return json({ stream });
});
