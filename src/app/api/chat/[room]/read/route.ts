import type { NextRequest } from "next/server";
import { requireAuth } from "@/server/auth";
import { handler, json } from "@/server/http";
import { markRoomRead } from "@/server/rooms";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  const lastReadAt = await markRoomRead(roomId, user.id);
  return json({ ok: true, lastReadAt });
});
