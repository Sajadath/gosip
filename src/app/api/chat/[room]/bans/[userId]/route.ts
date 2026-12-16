import type { NextRequest } from "next/server";
import { requireAuth } from "@/server/auth";
import { handler, json } from "@/server/http";
import { listBannedMembers, unbanMember } from "@/server/rooms";

type Context = { params: Promise<{ room: string; userId: string }> };

export const dynamic = "force-dynamic";

export const DELETE = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId, userId } = await params;
  await unbanMember(roomId, user.id, userId);
  const banned = await listBannedMembers(roomId, user.id);
  return json({ banned });
});
