import type { NextRequest } from "next/server";
import { idSchema, reactionSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { handler, json, readJson } from "@/server/http";
import { toggleReaction } from "@/server/messages";
import { enforceRateLimit } from "@/server/rate-limit";
import { requireRoomAccess } from "@/server/rooms";

type Context = { params: Promise<{ room: string; id: string }> };

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId, id: rawId } = await params;
  const access = await requireRoomAccess(roomId, user.id);
  const id = idSchema.parse(rawId);
  enforceRateLimit(`react:${user.id}`, 40, 10_000);

  const { emoji } = reactionSchema.parse(await readJson(request));
  const reactions = await toggleReaction(access.room.id, id, user, emoji);
  return json({ reactions });
});
