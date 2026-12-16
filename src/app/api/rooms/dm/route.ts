import type { NextRequest } from "next/server";
import { createDmSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { prisma } from "@/server/db";
import { handler, HttpError, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { getOrCreateDm } from "@/server/rooms";

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  enforceRateLimit(`create-dm:${user.id}`, 20, 60_000);

  const input = createDmSchema.parse(await readJson(request));
  const target = input.userId
    ? await prisma.user.findUnique({ where: { id: input.userId } })
    : await prisma.user.findUnique({ where: { username: input.username } });

  if (!target) throw new HttpError(404, "User not found");

  const room = await getOrCreateDm(user.id, target.id);
  return json({ room });
});
