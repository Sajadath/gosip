import type { NextRequest } from "next/server";
import { typingSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { handler, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { getHub } from "@/server/realtime";
import { requireRoomAccess } from "@/server/rooms";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  const access = await requireRoomAccess(roomId, user.id);
  enforceRateLimit(`typing:${user.id}`, 30, 10_000);

  const { activity } = typingSchema.parse(await readJson(request));
  getHub(access.room.id).publish(
    { type: "typing", clientId: user.id, name: user.displayName, activity },
    { exceptClientId: user.id },
  );
  return json({ ok: true });
});
