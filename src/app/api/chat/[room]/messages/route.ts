import type { NextRequest } from "next/server";
import type { MessagePage } from "@/shared/chat";
import { createId } from "@/shared/id";
import { createMessageSchema, listQuerySchema } from "@/shared/schemas";
import { clientIp, handler, json, readJson, resolveRoom } from "@/server/http";
import { buildReplySnapshot, toMessage } from "@/server/messages";
import { enforceRateLimit } from "@/server/rate-limit";
import { getHub } from "@/server/realtime";
import { getRepository } from "@/server/storage";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

export const GET = handler(async (request: NextRequest, { params }: Context) => {
  const room = await resolveRoom(params);
  const { cursor, limit } = listQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
  const { items, nextCursor } = await getRepository(room).list({ cursor, limit });
  return json<MessagePage>({ messages: items.map((item) => toMessage(item, room)), nextCursor });
});

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const room = await resolveRoom(params);
  enforceRateLimit(`message:${clientIp(request)}`, 30, 10_000);

  const input = createMessageSchema.parse(await readJson(request));
  const { message: stored, created } = await getRepository(room).create({
    id: input.id ?? createId(),
    value: input.text,
    name: input.name,
    senderId: input.senderId,
    date: new Date().toISOString(),
    replyTo: await buildReplySnapshot(room, input.replyToId),
  });

  const message = toMessage(stored, room);
  if (created) getHub(room).publish({ type: "message.created", message });
  return json({ message }, { status: created ? 201 : 200 });
});
