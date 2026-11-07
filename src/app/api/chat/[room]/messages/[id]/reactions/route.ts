import type { NextRequest } from "next/server";
import type { Reaction } from "@/shared/chat";
import { idSchema, reactionSchema } from "@/shared/schemas";
import { clientIp, handler, json, readJson, resolveRoom } from "@/server/http";
import { toReactions } from "@/server/messages";
import { enforceRateLimit } from "@/server/rate-limit";
import { getHub } from "@/server/realtime";
import { getRepository } from "@/server/storage";

type Context = { params: Promise<{ room: string; id: string }> };

/** Toggles the caller's reaction and broadcasts the message's new reaction set. */
export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const room = await resolveRoom(params);
  const id = idSchema.parse((await params).id);
  enforceRateLimit(`react:${clientIp(request)}`, 40, 10_000);

  const { emoji, clientId, name } = reactionSchema.parse(await readJson(request));
  const updated = await getRepository(room).toggleReaction(id, emoji, { id: clientId, name });
  const reactions: Reaction[] = toReactions(updated.reactions) ?? [];

  getHub(room).publish({ type: "message.reactions", id, reactions });
  return json({ reactions });
});
