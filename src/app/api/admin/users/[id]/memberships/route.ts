import type { NextRequest } from "next/server";
import { PUBLIC_LOUNGE_ID } from "@/shared/chat";
import { assertSameOrigin, requireManagedUser } from "@/server/auth";
import { prisma } from "@/server/db";
import { handler, HttpError, json } from "@/server/http";
import { getHub, publishToUser } from "@/server/realtime";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const DELETE = handler(async (request: NextRequest, { params }: Context) => {
  assertSameOrigin(request);
  const { id } = await params;
  await requireManagedUser(request,id)

  const roomId = new URL(request.url).searchParams.get("roomId");
  if (!roomId) throw new HttpError(400, "roomId query parameter is required");
  if (roomId === PUBLIC_LOUNGE_ID) {
    throw new HttpError(400, "Cannot remove a user from the public lounge; suspend or ban them instead");
  }

  const membership = await prisma.roomMember.findUnique({
    where: { roomId_userId: { roomId, userId: id } },
    include: { room: true },
  });
  if (!membership) throw new HttpError(404, "Membership not found");
  if (membership.room.kind === "saved") {
    throw new HttpError(400, "Cannot remove a user from their Saved Messages room");
  }

  // If removing the owner of a group, transfer ownership if another member exists
  if (membership.room.kind === "group" && membership.role === "owner") {
    const nextOwner = await prisma.roomMember.findFirst({
      where: { roomId, userId: { not: id } },
      orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
    });
    if (nextOwner) {
      await prisma.$transaction([
        prisma.roomMember.update({ where: { id: nextOwner.id }, data: { role: "owner" } }),
        prisma.room.update({ where: { id: roomId }, data: { ownerId: nextOwner.userId } }),
      ]);
    }
  }

  await prisma.roomMember.delete({ where: { id: membership.id } });
  getHub(roomId).disconnectUser(id, { type: "member.kicked", roomId, userId: id, banned: false });
  getHub(roomId).announceMembers();
  publishToUser(id, {
    type: "inbox.room.removed",
    roomId,
    banned: false,
    roomTitle: membership.room.title,
  });

  return json({ ok: true });
});
