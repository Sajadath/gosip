import type { NextRequest } from "next/server";
import { batchForwardSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { handler, json, readJson } from "@/server/http";
import { forwardMessagesBatch } from "@/server/messages";
import { enforceRateLimit } from "@/server/rate-limit";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ room: string }> };

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const { room } = await params;
  const { user } = await requireAuth(request);
  enforceRateLimit(`forward-batch:${user.id}`, 30, 60_000);

  const input = batchForwardSchema.parse(await readJson(request));
  const result = await forwardMessagesBatch(room, input.messageIds, user, {
    targetRoomIds: input.targetRoomIds,
    targetUserIds: input.targetUserIds,
    comment: input.comment,
  });
  return json(result);
});
