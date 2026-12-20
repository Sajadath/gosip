import type { NextRequest } from "next/server";
import { assertSameOrigin, requireManagedUser } from "@/server/auth";
import { deleteAvatarFile, receiveAndSaveAvatar } from "@/server/avatars";
import { avatarUrl } from "@/server/config";
import { prisma } from "@/server/db";
import { handler, HttpError, json } from "@/server/http";
import { getHub } from "@/server/realtime";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  assertSameOrigin(request);
  const { id } = await params;
  await requireManagedUser(request,id)

  const target = await prisma.user.findUnique({ where: { id }, select: { id: true, avatarPath: true } });
  if (!target) throw new HttpError(404, "User not found");

  const nextPath = await receiveAndSaveAvatar(request, "u");
  await prisma.user.update({ where: { id: target.id }, data: { avatarPath: nextPath } });
  if (target.avatarPath) await deleteAvatarFile(target.avatarPath);

  const memberships = await prisma.roomMember.findMany({
    where: { userId: target.id },
    select: { roomId: true },
  });
  for (const m of memberships) getHub(m.roomId).announceMembers();

  return json({ avatarUrl: avatarUrl(nextPath) });
});
