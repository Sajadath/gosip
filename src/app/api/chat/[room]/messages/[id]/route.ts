import type { NextRequest } from "next/server";
import { editMessageSchema, idSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { handler, json, readJson } from "@/server/http";
import { deleteMessage, editMessage } from "@/server/messages";
import { enforceRateLimit } from "@/server/rate-limit";
import { requireRoomAccess } from "@/server/rooms";

type Context = { params: Promise<{ room: string; id: string }> };

export const dynamic = "force-dynamic";

export const PATCH = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId, id: rawId } = await params;
  const access = await requireRoomAccess(roomId, user.id);
  const id = idSchema.parse(rawId);
  enforceRateLimit(`edit:${user.id}`, 30, 10_000);

  const { text } = editMessageSchema.parse(await readJson(request));
  const message = await editMessage(access.room.id, id, user, text);
  return json({ message });
});

export const DELETE = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId, id: rawId } = await params;
  const access = await requireRoomAccess(roomId, user.id);
  const id = idSchema.parse(rawId);
  enforceRateLimit(`delete:${user.id}`, 30, 10_000);

  await deleteMessage(access.room.id, id, user, access.role);
  return json({ ok: true });
});
