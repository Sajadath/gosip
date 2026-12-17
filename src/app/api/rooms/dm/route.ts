import type { NextRequest } from "next/server";
import { createDmSchema } from "@/shared/schemas";
import { requireAuth, toPublicUser } from "@/server/auth";
import { prisma } from "@/server/db";
import { handler, HttpError, json, readJson } from "@/server/http";
import { createMessage } from "@/server/messages";
import { enforceRateLimit } from "@/server/rate-limit";
import { isUserOnline } from "@/server/realtime";
import { findExistingDm, getOrCreateDm } from "@/server/rooms";

export const dynamic = "force-dynamic";

/** Non-mutating lookup: returns an existing DM room if one has messages, or null + peer profile for draft DM navigation. */
export const GET = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  const userId = request.nextUrl.searchParams.get("userId")?.trim() || undefined;
  const username = request.nextUrl.searchParams.get("username")?.trim().toLowerCase().replace(/^@+/, "") || undefined;
  if (!userId && !username) throw new HttpError(400, "Provide a userId or username");

  const target = userId
    ? await prisma.user.findUnique({ where: { id: userId } })
    : await prisma.user.findUnique({ where: { username } });

  if (!target) throw new HttpError(404, "User not found");

  const room = await findExistingDm(user.id, target.id);
  return json({
    room,
    target: toPublicUser(target, isUserOnline(target.id)),
  });
});

/** Creates (or retrieves) a DM room; when initialMessage is supplied, sends the first message atomically. */
export const POST = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  enforceRateLimit(`create-dm:${user.id}`, 20, 60_000);

  const input = createDmSchema.parse(await readJson(request));
  const target = input.userId
    ? await prisma.user.findUnique({ where: { id: input.userId } })
    : await prisma.user.findUnique({ where: { username: input.username } });

  if (!target) throw new HttpError(404, "User not found");

  const room = await getOrCreateDm(user.id, target.id);

  if (input.initialMessage) {
    const { message } = await createMessage(room.id, user, {
      id: input.initialMessage.id,
      text: input.initialMessage.text.trim(),
    });
    return json({ room, message }, { status: 201 });
  }

  return json({ room });
});
