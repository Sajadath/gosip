import type { NextRequest } from "next/server";
import { requireAuth, toPublicUser } from "@/server/auth";
import { prisma } from "@/server/db";
import { handler, HttpError, json } from "@/server/http";
import { isUserOnline } from "@/server/realtime";

type Context = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

export const GET = handler(async (request: NextRequest, { params }: Context) => {
  const { user: viewer } = await requireAuth(request);
  const { id } = await params;

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) throw new HttpError(404, "User not found");

  let sharedGroupsCount = 0;
  if (target.id !== viewer.id) {
    const viewerGroups = await prisma.roomMember.findMany({
      where: { userId: viewer.id, room: { kind: { in: ["group", "lounge"] } } },
      select: { roomId: true },
    });
    const ids = viewerGroups.map((r) => r.roomId);
    if (ids.length > 0) {
      sharedGroupsCount = await prisma.roomMember.count({
        where: { userId: target.id, roomId: { in: ids } },
      });
    }
  }

  return json({
    user: {
      ...toPublicUser(target, isUserOnline(target.id)),
      sharedGroupsCount,
    },
    isSelf: target.id === viewer.id,
  });
});
