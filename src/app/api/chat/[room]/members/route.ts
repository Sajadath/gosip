import type { NextRequest } from "next/server";
import { addMemberSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { prisma } from "@/server/db";
import { handler, HttpError, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { getHub } from "@/server/realtime";
import { addMemberToGroup, listBannedMembers, requireRoomAccess } from "@/server/rooms";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

export const GET = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  const access = await requireRoomAccess(roomId, user.id);

  const [members, banned] = await Promise.all([
    getHub(access.room.id).members(),
    listBannedMembers(access.room.id, user.id),
  ]);
  return json({ members, banned });
});

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  enforceRateLimit(`add-member:${user.id}`, 20, 60_000);

  const input = addMemberSchema.parse(await readJson(request));
  const target = input.userId
    ? await prisma.user.findUnique({ where: { id: input.userId } })
    : await prisma.user.findUnique({ where: { username: input.username } });

  if (!target) throw new HttpError(404, "User not found");

  await addMemberToGroup(roomId, user.id, target);
  const members = await getHub(roomId).members();
  return json({ members }, { status: 201 });
});
