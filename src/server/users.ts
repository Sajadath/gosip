import { deleteAvatarFile } from "./avatars";
import { deleteBackgroundFile } from "./backgrounds";
import { prisma, reclaimDbSpace } from "./db";
import { disconnectUserEverywhere, getHub } from "./realtime";
import { savedRoomId } from "./rooms";
import { deleteMessagesStorage, deleteRoomStorage } from "./storage-cleanup";

/**
 * Permanently deletes a user, transfers or removes owned groups, deletes their Saved Messages
 * room & uploaded attachments, disconnects active SSE sessions, and reclaims SQLite space.
 */
export async function permanentlyDeleteUser(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return false;

  const savedId = savedRoomId(user.id);
  const [memberships, ownedMessages] = await Promise.all([
    prisma.roomMember.findMany({ where: { userId: user.id }, include: { room: true } }),
    prisma.message.findMany({
      where: { senderId: user.id, attachmentDiskName: { not: null } },
      select: { roomId: true, attachmentDiskName: true },
    }),
  ]);

  disconnectUserEverywhere(user.id);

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

  // Delete the user (cascades sessions, memberships, reactions, bans) and remove avatar/background
  await prisma.user.delete({ where: { id: user.id } });
  await Promise.all([deleteAvatarFile(user.avatarPath), deleteBackgroundFile(user.chatBgPath)]);
  await reclaimDbSpace(true);

  for (const m of memberships) getHub(m.roomId).announceMembers();
  return true;
}
