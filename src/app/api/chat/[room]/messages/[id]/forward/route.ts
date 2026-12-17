import type { NextRequest } from "next/server";
import { forwardMessageSchema, idSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { handler, json, readJson } from "@/server/http";
import { forwardMessage } from "@/server/messages";
import { enforceRateLimit } from "@/server/rate-limit";

type Context = { params: Promise<{ room: string; id: string }> };

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId, id: rawId } = await params;
  const id = idSchema.parse(rawId);
  enforceRateLimit(`forward:${user.id}`, 20, 30_000);

  const input = forwardMessageSchema.parse(await readJson(request));
  const result = await forwardMessage(roomId, id, user, input);
  return json(result, { status: 201 });
});
