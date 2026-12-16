import type { NextRequest } from "next/server";
import { streamSignalSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { handler, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { requireRoomAccess } from "@/server/rooms";
import { relayStreamSignal } from "@/server/streams";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  const access = await requireRoomAccess(roomId, user.id);
  enforceRateLimit(`stream-signal:${user.id}`, 160, 10_000);

  const input = streamSignalSchema.parse(await readJson(request));
  relayStreamSignal({
    roomId: access.room.id,
    streamId: input.streamId,
    fromPeerId: input.fromPeerId,
    fromUser: user,
    toPeerId: input.toPeerId,
    signal: input.signal,
  });
  return json({ ok: true });
});
