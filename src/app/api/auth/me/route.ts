import type { NextRequest } from "next/server";
import { deleteAccountSchema, updateProfileSchema } from "@/shared/schemas";
import { clearSessionCookie, getSession, requireAuth, toAuthUser, verifyPassword } from "@/server/auth";
import { deleteAvatarFile } from "@/server/avatars";
import { deleteBackgroundFile } from "@/server/backgrounds";
import { prisma, reclaimDbSpace } from "@/server/db";
import { clientIp, handler, HttpError, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { getHub } from "@/server/realtime";
import { savedRoomId } from "@/server/rooms";
import { deleteMessagesStorage, deleteRoomStorage } from "@/server/storage-cleanup";

export const dynamic = "force-dynamic";

export const GET = handler(async (request: NextRequest) => {
  const ctx = await getSession(request);
  if (!ctx) return json({ user: null });
  return json({ user: toAuthUser(ctx.user) });
});

export const PATCH = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  enforceRateLimit(`profile:${user.id}`, 20, 60_000);

  const input = updateProfileSchema.parse(await readJson(request));
  if (input.username && input.username !== user.username) {
    const taken = await prisma.user.findUnique({ where: { username: input.username }, select: { id: true } });
    if (taken && taken.id !== user.id) {
      throw new HttpError(409, `Username @${input.username} is already taken`);
    }
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
      ...(input.username !== undefined ? { username: input.username } : {}),
      ...(input.bio !== undefined ? { bio: input.bio } : {}),
    },
  });

  // Notify every room this user is in so their display name / avatar updates live.
  const memberships = await prisma.roomMember.findMany({
    where: { userId: user.id },
    select: { roomId: true },
  });
  for (const m of memberships) getHub(m.roomId).announceMembers();

  return json({ user: toAuthUser(updated) });
});

/** Permanently deletes the account, user avatar, Saved Messages files, and reclaims storage. */
export const DELETE = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  enforceRateLimit(`delete-account:${clientIp(request)}`, 5, 15 * 60_000);

  const { password } = deleteAccountSchema.parse(await readJson(request));
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) throw new HttpError(401, "Incorrect password");

  const savedId = savedRoomId(user.id);
  const [memberships, ownedMessages] = await Promise.all([
    prisma.roomMember.findMany({ where: { userId: user.id }, include: { room: true } }),
    prisma.message.findMany({
      where: { senderId: user.id, attachmentDiskName: { not: null } },
      select: { roomId: true, attachmentDiskName: true },
    }),
  ]);

  // Transfer ownership of any groups the user owns, or delete empty groups
  for (const m of memberships) {
    if (m.room.kind === "group" && m.role === "owner") {
      const nextOwner = await prisma.roomMember.findFirst({
        where: { roomId: m.roomId, userId: { not: user.id } },
        orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
      });
      if (nextOwner) {
        await prisma.$transaction([
          prisma.roomMember.update({ where: { id: nextOwner.id }, data: { role: "owner" } }),
          prisma.room.update({ where: { id: m.roomId }, data: { ownerId: nextOwner.userId } }),
        ]);
      } else {
        getHub(m.roomId).closeAll({ type: "room.deleted", roomId: m.roomId });
        await prisma.room.delete({ where: { id: m.roomId } });
        await deleteRoomStorage(m.roomId, m.room.avatarPath);
      }
    }
  }

  // Delete Saved Messages room and all its files
  const savedRoom = await prisma.room.findUnique({ where: { id: savedId } });
  if (savedRoom) {
    getHub(savedId).closeAll({ type: "room.deleted", roomId: savedId });
    await prisma.room.delete({ where: { id: savedId } });
    await deleteRoomStorage(savedId, savedRoom.avatarPath);
  }

  // Delete attachments on the user's messages & remove user messages
  await prisma.message.deleteMany({ where: { senderId: user.id } });
  await deleteMessagesStorage(ownedMessages);

  // Delete the user (cascades sessions, memberships, reactions, bans) and remove avatar
  await prisma.user.delete({ where: { id: user.id } });
  await Promise.all([deleteAvatarFile(user.avatarPath), deleteBackgroundFile(user.chatBgPath)]);
  await reclaimDbSpace(true);

  for (const m of memberships) getHub(m.roomId).announceMembers();

  const response = json({ ok: true });
  clearSessionCookie(response, request);
  return response;
});
