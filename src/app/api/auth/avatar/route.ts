import type { NextRequest } from "next/server";
import { requireAuth, toAuthUser } from "@/server/auth";
import { deleteAvatarFile, receiveAndSaveAvatar } from "@/server/avatars";
import { prisma } from "@/server/db";
import { handler, json } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { getHub } from "@/server/realtime";

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  enforceRateLimit(`avatar:${user.id}`, 10, 60_000);

  const fileName = await receiveAndSaveAvatar(request, "u");
  const oldPath = user.avatarPath;

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { avatarPath: fileName },
  });

  if (oldPath && oldPath !== fileName) {
    await deleteAvatarFile(oldPath);
  }

  const memberships = await prisma.roomMember.findMany({
    where: { userId: user.id },
    select: { roomId: true },
  });
  for (const m of memberships) getHub(m.roomId).announceMembers();

  return json({ user: toAuthUser(updated) });
});

export const DELETE = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  const oldPath = user.avatarPath;

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { avatarPath: null },
  });

  if (oldPath) await deleteAvatarFile(oldPath);

  const memberships = await prisma.roomMember.findMany({
    where: { userId: user.id },
    select: { roomId: true },
  });
  for (const m of memberships) getHub(m.roomId).announceMembers();

  return json({ user: toAuthUser(updated) });
});
