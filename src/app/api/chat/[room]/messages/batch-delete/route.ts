import type { NextRequest } from "next/server";
import { batchDeleteMessagesSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { handler, json, readJson } from "@/server/http";
import { deleteMessagesBatch } from "@/server/messages";
import { enforceRateLimit } from "@/server/rate-limit";
import { requireRoomAccess } from "@/server/rooms";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ room: string }> };

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const { room } = await params;
  const { user } = await requireAuth(request);
  enforceRateLimit(`delete-batch:${user.id}`, 30, 60_000);

  const access = await requireRoomAccess(room, user.id);
  const { messageIds } = batchDeleteMessagesSchema.parse(await readJson(request));
  const result = await deleteMessagesBatch(access.room.id, messageIds, user, access.role);
  return json(result);
});
