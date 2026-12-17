import type { NextRequest } from "next/server";
import { muteRoomSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { handler, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { setRoomMute } from "@/server/rooms";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

export const PATCH = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  enforceRateLimit(`mute:${user.id}`, 30, 60_000);

  const input = muteRoomSchema.parse(await readJson(request));
  const result = await setRoomMute(roomId, user.id, input.muted, input.durationMinutes);
  return json(result);
});
