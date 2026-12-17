import type { NextRequest } from "next/server";
import type { MessagePage } from "@/shared/chat";
import { createMessageSchema, listQuerySchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { handler, json, readJson } from "@/server/http";
import { createMessage, listMessages } from "@/server/messages";
import { enforceRateLimit } from "@/server/rate-limit";
import { requireRoomAccess } from "@/server/rooms";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

export const GET = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  const access = await requireRoomAccess(roomId, user.id);

  const { cursor, limit } = listQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
  const page = await listMessages(access.room.id, {
    cursor,
    limit,
    afterDate: access.member.clearedAt,
  });
  return json<MessagePage>(page);
});

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  const access = await requireRoomAccess(roomId, user.id);
  enforceRateLimit(`message:${user.id}`, 35, 10_000);

  const input = createMessageSchema.parse(await readJson(request));
  const { message, created } = await createMessage(access.room.id, user, {
    id: input.id,
    text: input.text.trim(),
    replyToId: input.replyToId,
  });

  return json({ message }, { status: created ? 201 : 200 });
});
