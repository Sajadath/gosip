import type { NextRequest } from "next/server";
import { deleteRoomSchema, updateRoomSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { handler, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { deleteRoomPermanently, requireRoomAccess, updateGroup } from "@/server/rooms";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

export const GET = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  const access = await requireRoomAccess(roomId, user.id, { allowInviteJoin: true });
  return json({ room: access.info });
});

export const PATCH = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  enforceRateLimit(`room-update:${user.id}`, 20, 60_000);

  const input = updateRoomSchema.parse(await readJson(request));
  const room = await updateGroup(roomId, user.id, input);
  return json({ room });
});

export const DELETE = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  enforceRateLimit(`room-delete:${user.id}`, 10, 60_000);

  const body = await request.json().catch(() => ({}));
  const { scope } = deleteRoomSchema.parse(body);
  const result = await deleteRoomPermanently(roomId, user.id, scope);
  return json({ ok: true, ...result });
});
