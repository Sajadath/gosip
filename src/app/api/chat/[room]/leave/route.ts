import type { NextRequest } from "next/server";
import { leaveRoomSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { handler, json } from "@/server/http";
import { leaveGroup } from "@/server/rooms";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  const body = await request.json().catch(() => ({}));
  const { deleteForEveryone } = leaveRoomSchema.parse(body);
  const result = await leaveGroup(roomId, user.id, { deleteForEveryone });
  return json({ ok: true, ...result });
});
