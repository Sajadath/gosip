import type { NextRequest } from "next/server";
import { requireAuth } from "@/server/auth";
import { receiveAndSaveAvatar } from "@/server/avatars";
import { handler, json } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { updateGroupAvatar } from "@/server/rooms";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  enforceRateLimit(`group-avatar:${user.id}`, 10, 60_000);

  const fileName = await receiveAndSaveAvatar(request, "g");
  const room = await updateGroupAvatar(roomId, user.id, fileName);
  return json({ room });
});

export const DELETE = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  const room = await updateGroupAvatar(roomId, user.id, null);
  return json({ room });
});
