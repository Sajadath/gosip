import type { Room as PrismaRoom, RoomMember, User } from "@prisma/client";
import { randomInt } from "node:crypto";
import {
  PUBLIC_LOUNGE_ID,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_PATTERN,
  roomHref,
  type AttachmentKind,
  type BannedMember,
  type LastMessagePreview,
  type MemberRole,
  type PinnedMessagePreview,
  type Room,
  type RoomInfo,
  type RoomKind,
} from "@/shared/chat";
import { createId } from "@/shared/id";
import { toPublicUser } from "./auth";
import { deleteAvatarFile } from "./avatars";
import { avatarUrl } from "./config";
import { ensureDbReady, prisma } from "./db";
import { HttpError } from "./http";
import { getHub, isUserOnline } from "./realtime";
import { deleteRoomStorage } from "./storage-cleanup";

export function savedRoomId(userId: string): string {
  return `saved_${userId}`;
}

export function generateInviteCode(): string {
  const chars = Array.from({ length: 12 }, () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)]);
  return `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8).join("")}`;
}

function asRole(role: string | undefined): MemberRole {
  if (role === "owner" || role === "admin") return role;
  return "member";
}

function asKind(kind: string): RoomKind {
  if (kind === "lounge" || kind === "group" || kind === "dm" || kind === "saved") return kind;
  return "group";
}

function toPinnedPreview(msg: {
  id: string;
  senderName: string;
  text: string;
  attachmentKind: string | null;
  attachmentVoice: boolean;
} | null): PinnedMessagePreview | null {
  if (!msg) return null;
  return {
    id: msg.id,
    senderName: msg.senderName,
    text: msg.text,
    attachmentKind: (msg.attachmentKind as AttachmentKind | null) ?? undefined,
    voice: msg.attachmentVoice || undefined,
  };
}

function toLastPreview(msg: {
  id: string;
  senderName: string;
  text: string;
  createdAt: Date;
  attachmentKind: string | null;
  attachmentVoice: boolean;
} | null): LastMessagePreview | null {
  if (!msg) return null;
  return {
    id: msg.id,
    senderName: msg.senderName,
    text: msg.text,
    createdAt: msg.createdAt.toISOString(),
    attachmentKind: (msg.attachmentKind as AttachmentKind | null) ?? undefined,
    voice: msg.attachmentVoice || undefined,
  };
}

export async function buildRoomInfo(room: PrismaRoom, viewerId: string): Promise<RoomInfo> {
  const [membership, memberCount, owner, pinned, lastMsg, dmOther] = await Promise.all([
    prisma.roomMember.findUnique({ where: { roomId_userId: { roomId: room.id, userId: viewerId } } }),
    prisma.roomMember.count({ where: { roomId: room.id } }),
    room.ownerId
      ? prisma.user.findUnique({ where: { id: room.ownerId }, select: { id: true, displayName: true } })
      : null,
    room.pinnedMessageId
      ? prisma.message.findFirst({
          where: { id: room.pinnedMessageId, roomId: room.id },
          select: { id: true, senderName: true, text: true, attachmentKind: true, attachmentVoice: true },
        })
      : null,
    prisma.message.findFirst({
      where: { roomId: room.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, senderName: true, text: true, createdAt: true, attachmentKind: true, attachmentVoice: true },
    }),
    room.kind === "dm"
      ? prisma.roomMember.findFirst({
          where: { roomId: room.id, userId: { not: viewerId } },
          include: { user: true },
        })
      : null,
  ]);

  const kind = asKind(room.kind);
  const peer = dmOther?.user ? toPublicUser(dmOther.user, isUserOnline(dmOther.user.id)) : null;

  return {
    id: room.id,
    kind,
    title: kind === "dm" && peer ? peer.displayName : room.title,
    description: kind === "dm" && peer ? peer.bio : room.description,
    avatarUrl: kind === "dm" && peer ? peer.avatarUrl : avatarUrl(room.avatarPath),
    href: roomHref(room.id),
    inviteCode: kind === "group" ? room.inviteCode : null,
    myRole: membership ? asRole(membership.role) : undefined,
    memberCount,
    onlineCount: getHub(room.id).onlineCount(),
    pinnedMessage: toPinnedPreview(pinned),
    peer,
    lastMessage: toLastPreview(lastMsg),
    createdAt: room.createdAt.toISOString(),
    updatedAt: room.updatedAt.toISOString(),
    createdBy: owner ? { id: owner.id, name: owner.displayName } : null,
  };
}

/** Ensures the user's private Saved Messages room exists. */
export async function ensureSavedRoom(userId: string): Promise<RoomInfo> {
  await ensureDbReady();
  const id = savedRoomId(userId);
  const room = await prisma.room.upsert({
    where: { id },
    update: {},
    create: {
      id,
      kind: "saved",
      title: "Saved Messages",
      description: "Private cloud storage for your notes, links, voice memos, and files.",
      ownerId: userId,
      members: {
        create: { id: createId(16), userId, role: "owner" },
      },
    },
  });
  await prisma.roomMember.upsert({
    where: { roomId_userId: { roomId: id, userId } },
    update: {},
    create: { id: createId(16), roomId: id, userId, role: "owner" },
  });
  return buildRoomInfo(room, userId);
}

/** Ensures user is enrolled in Gosip Lounge unless banned. */
export async function ensureLoungeMembership(userId: string): Promise<void> {
  await ensureDbReady();
  const banned = await prisma.roomBan.findUnique({
    where: { roomId_userId: { roomId: PUBLIC_LOUNGE_ID, userId } },
  });
  if (banned) return;
  await prisma.roomMember.upsert({
    where: { roomId_userId: { roomId: PUBLIC_LOUNGE_ID, userId } },
    update: {},
    create: { id: createId(16), roomId: PUBLIC_LOUNGE_ID, userId, role: "member" },
  });
}

/** Lists every room the authenticated user belongs to, sorted by most recent activity. */
export async function listUserRooms(userId: string): Promise<RoomInfo[]> {
  await ensureDbReady();
  await Promise.all([ensureSavedRoom(userId), ensureLoungeMembership(userId)]);

  const memberships = await prisma.roomMember.findMany({
    where: { userId },
    include: { room: true },
  });

  const infos = await Promise.all(memberships.map((m) => buildRoomInfo(m.room, userId)));
  return infos.sort((a, b) => {
    const aTime = a.lastMessage?.createdAt ?? a.updatedAt ?? a.createdAt ?? "";
    const bTime = b.lastMessage?.createdAt ?? b.updatedAt ?? b.createdAt ?? "";
    // Keep public lounge & saved messages easy to find if both empty
    if (aTime !== bTime) return bTime.localeCompare(aTime);
    if (a.kind === "saved") return -1;
    if (b.kind === "saved") return 1;
    if (a.kind === "lounge") return -1;
    if (b.kind === "lounge") return 1;
    return a.title.localeCompare(b.title);
  });
}

export interface RoomAccessContext {
  room: PrismaRoom;
  member: RoomMember;
  role: MemberRole;
  info: RoomInfo;
}

/**
 * Resolves a room by ID or group inviteCode, verifies ban & membership rules,
 * auto-joins Lounge or invite-link visitors when allowed, and returns access context.
 */
export async function requireRoomAccess(
  roomIdOrCode: string,
  userId: string,
  options: { allowInviteJoin?: boolean } = {},
): Promise<RoomAccessContext> {
  await ensureDbReady();

  let room = await prisma.room.findUnique({ where: { id: roomIdOrCode } });
  let matchedByInvite = false;

  if (!room && ROOM_CODE_PATTERN.test(roomIdOrCode)) {
    room = await prisma.room.findUnique({ where: { inviteCode: roomIdOrCode } });
    matchedByInvite = !!room;
  }

  if (!room) throw new HttpError(404, "Room not found");

  if (room.kind === "saved" && room.ownerId !== userId) {
    throw new HttpError(403, "You don't have access to this room");
  }

  const ban = await prisma.roomBan.findUnique({
    where: { roomId_userId: { roomId: room.id, userId } },
  });
  if (ban) {
    throw new HttpError(
      403,
      ban.reason ? `You were banned from this group: ${ban.reason}` : "You were banned from this group",
    );
  }

  let member = await prisma.roomMember.findUnique({
    where: { roomId_userId: { roomId: room.id, userId } },
  });

  if (!member) {
    const canJoin =
      room.kind === "lounge" ||
      (room.kind === "group" && options.allowInviteJoin && (matchedByInvite || room.inviteCode === roomIdOrCode));

    if (!canJoin) {
      throw new HttpError(403, "You are not a member of this room");
    }

    member = await prisma.roomMember.create({
      data: { id: createId(16), roomId: room.id, userId, role: "member" },
    });
    getHub(room.id).announceMembers();
  }

  const info = await buildRoomInfo(room, userId);
  return { room, member, role: asRole(member.role), info };
}

export async function createGroup({
  title,
  description,
  memberUsernames,
  creator,
}: {
  title: string;
  description?: string;
  memberUsernames?: string[];
  creator: User;
}): Promise<RoomInfo> {
  await ensureDbReady();

  const extraUsers =
    memberUsernames && memberUsernames.length > 0
      ? await prisma.user.findMany({
          where: {
            username: { in: memberUsernames.map((u) => u.toLowerCase()) },
            id: { not: creator.id },
          },
          select: { id: true },
        })
      : [];

  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateInviteCode();
    const existing = await prisma.room.findFirst({
      where: { OR: [{ id: code }, { inviteCode: code }] },
      select: { id: true },
    });
    if (existing) continue;

    const room = await prisma.room.create({
      data: {
        id: code,
        kind: "group",
        title: title.trim(),
        description: (description ?? "").trim(),
        inviteCode: code,
        ownerId: creator.id,
        members: {
          create: [
            { id: createId(16), userId: creator.id, role: "owner" },
            ...extraUsers.map((u) => ({ id: createId(16), userId: u.id, role: "member" })),
          ],
        },
      },
    });
    return buildRoomInfo(room, creator.id);
  }

  throw new HttpError(500, "Could not allocate a group code");
}

export async function getOrCreateDm(viewerId: string, targetUserId: string): Promise<RoomInfo> {
  await ensureDbReady();
  if (viewerId === targetUserId) return ensureSavedRoom(viewerId);

  const target = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!target) throw new HttpError(404, "User not found");

  const dmKey = [viewerId, targetUserId].sort().join(":");
  let room = await prisma.room.findUnique({ where: { dmKey } });

  if (!room) {
    room = await prisma.room.create({
      data: {
        id: `dm_${createId(14)}`,
        kind: "dm",
        title: target.displayName,
        dmKey,
        members: {
          create: [
            { id: createId(16), userId: viewerId, role: "member" },
            { id: createId(16), userId: targetUserId, role: "member" },
          ],
        },
      },
    });
  } else {
    // Re-add viewer if they had previously left the DM.
    await prisma.roomMember.upsert({
      where: { roomId_userId: { roomId: room.id, userId: viewerId } },
      update: {},
      create: { id: createId(16), roomId: room.id, userId: viewerId, role: "member" },
    });
  }

  return buildRoomInfo(room, viewerId);
}

export async function updateGroup(
  roomId: Room,
  actorId: string,
  patch: { title?: string; description?: string; pinnedMessageId?: string | null; resetInviteCode?: boolean },
): Promise<RoomInfo> {
  const access = await requireRoomAccess(roomId, actorId);
  const { room, role } = access;

  if (room.kind === "group") {
    if (role !== "owner" && role !== "admin") {
      throw new HttpError(403, "Only group owners and admins can edit group settings");
    }
  } else if (room.kind === "saved") {
    if (patch.title !== undefined || patch.description !== undefined || patch.resetInviteCode) {
      throw new HttpError(400, "Only pinned messages can be updated in Saved Messages");
    }
  } else if (room.kind === "dm") {
    if (patch.title !== undefined || patch.description !== undefined || patch.resetInviteCode) {
      throw new HttpError(400, "Direct message metadata cannot be edited");
    }
  } else if (room.kind === "lounge") {
    throw new HttpError(403, "Gosip Lounge settings cannot be edited");
  }

  if (patch.pinnedMessageId) {
    const exists = await prisma.message.findFirst({
      where: { id: patch.pinnedMessageId, roomId: room.id },
      select: { id: true },
    });
    if (!exists) throw new HttpError(404, "Message to pin was not found in this room");
  }

  let nextInviteCode: string | undefined;
  if (patch.resetInviteCode && room.kind === "group") {
    for (let attempt = 0; attempt < 6; attempt++) {
      const candidate = generateInviteCode();
      const collision = await prisma.room.findUnique({ where: { inviteCode: candidate }, select: { id: true } });
      if (!collision) {
        nextInviteCode = candidate;
        break;
      }
    }
  }

  const updated = await prisma.room.update({
    where: { id: room.id },
    data: {
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.description !== undefined ? { description: patch.description.trim() } : {}),
      ...(patch.pinnedMessageId !== undefined ? { pinnedMessageId: patch.pinnedMessageId } : {}),
      ...(nextInviteCode !== undefined ? { inviteCode: nextInviteCode } : {}),
    },
  });

  const info = await buildRoomInfo(updated, actorId);
  getHub(room.id).publish({ type: "room.updated", room: info });
  return info;
}

export async function updateGroupAvatar(roomId: Room, actorId: string, newAvatarPath: string | null): Promise<RoomInfo> {
  const access = await requireRoomAccess(roomId, actorId);
  if (access.room.kind !== "group") {
    if (newAvatarPath) await deleteAvatarFile(newAvatarPath);
    throw new HttpError(400, "Only groups can have a group photo");
  }
  if (access.role !== "owner" && access.role !== "admin") {
    if (newAvatarPath) await deleteAvatarFile(newAvatarPath);
    throw new HttpError(403, "Only group owners and admins can change the group photo");
  }

  const oldPath = access.room.avatarPath;
  const updated = await prisma.room.update({
    where: { id: access.room.id },
    data: { avatarPath: newAvatarPath },
  });

  if (oldPath && oldPath !== newAvatarPath) {
    await deleteAvatarFile(oldPath);
  }

  const info = await buildRoomInfo(updated, actorId);
  getHub(access.room.id).publish({ type: "room.updated", room: info });
  return info;
}

export async function addMemberToGroup(roomId: Room, actorId: string, targetUser: User): Promise<void> {
  const access = await requireRoomAccess(roomId, actorId);
  if (access.room.kind !== "group") {
    throw new HttpError(400, "Members can only be added to groups");
  }
  if (access.role !== "owner" && access.role !== "admin") {
    throw new HttpError(403, "Only owners and admins can add members");
  }

  await prisma.$transaction([
    prisma.roomBan.deleteMany({ where: { roomId: access.room.id, userId: targetUser.id } }),
    prisma.roomMember.upsert({
      where: { roomId_userId: { roomId: access.room.id, userId: targetUser.id } },
      update: {},
      create: { id: createId(16), roomId: access.room.id, userId: targetUser.id, role: "member" },
    }),
  ]);

  getHub(access.room.id).announceMembers();
}

export async function removeMemberFromGroup(
  roomId: Room,
  actorId: string,
  targetUserId: string,
  options: { ban: boolean; reason?: string },
): Promise<void> {
  const access = await requireRoomAccess(roomId, actorId);
  if (access.room.kind !== "group") {
    throw new HttpError(400, "Members can only be removed from groups");
  }
  if (actorId === targetUserId) {
    throw new HttpError(400, "Use leave group to remove yourself");
  }
  if (access.role !== "owner" && access.role !== "admin") {
    throw new HttpError(403, "Only owners and admins can remove members");
  }

  const targetMembership = await prisma.roomMember.findUnique({
    where: { roomId_userId: { roomId: access.room.id, userId: targetUserId } },
  });
  if (!targetMembership && !options.ban) {
    throw new HttpError(404, "Member not found in this group");
  }

  const targetRole = asRole(targetMembership?.role);
  if (targetRole === "owner") {
    throw new HttpError(403, "The group owner cannot be removed");
  }
  if (access.role === "admin" && targetRole === "admin") {
    throw new HttpError(403, "Only the group owner can remove an admin");
  }

  await prisma.$transaction(async (tx) => {
    await tx.roomMember.deleteMany({ where: { roomId: access.room.id, userId: targetUserId } });
    if (options.ban) {
      await tx.roomBan.upsert({
        where: { roomId_userId: { roomId: access.room.id, userId: targetUserId } },
        update: { bannedById: actorId, reason: options.reason ?? "" },
        create: {
          id: createId(16),
          roomId: access.room.id,
          userId: targetUserId,
          bannedById: actorId,
          reason: options.reason ?? "",
        },
      });
    }
  });

  const hub = getHub(access.room.id);
  hub.disconnectUser(targetUserId, {
    type: "member.kicked",
    roomId: access.room.id,
    userId: targetUserId,
    banned: options.ban,
    reason: options.reason || undefined,
  });
  hub.announceMembers();
}

export async function setMemberRole(
  roomId: Room,
  actorId: string,
  targetUserId: string,
  role: "admin" | "member",
): Promise<void> {
  const access = await requireRoomAccess(roomId, actorId);
  if (access.room.kind !== "group") {
    throw new HttpError(400, "Roles only apply to groups");
  }
  if (access.role !== "owner") {
    throw new HttpError(403, "Only the group owner can manage admin roles");
  }
  if (actorId === targetUserId) {
    throw new HttpError(400, "You cannot change your own owner role");
  }

  const existing = await prisma.roomMember.findUnique({
    where: { roomId_userId: { roomId: access.room.id, userId: targetUserId } },
  });
  if (!existing) throw new HttpError(404, "Member not found in this group");

  await prisma.roomMember.update({
    where: { id: existing.id },
    data: { role },
  });
  getHub(access.room.id).announceMembers();
}

export async function listBannedMembers(roomId: Room, actorId: string): Promise<BannedMember[]> {
  const access = await requireRoomAccess(roomId, actorId);
  if (access.room.kind !== "group" || (access.role !== "owner" && access.role !== "admin")) {
    return [];
  }
  const bans = await prisma.roomBan.findMany({
    where: { roomId: access.room.id },
    include: { user: true, bannedBy: { select: { displayName: true } } },
    orderBy: { createdAt: "desc" },
  });
  return bans.map((ban) => ({
    id: ban.user.id,
    username: ban.user.username,
    name: ban.user.displayName,
    avatarUrl: avatarUrl(ban.user.avatarPath),
    reason: ban.reason,
    bannedAt: ban.createdAt.toISOString(),
    bannedBy: ban.bannedBy?.displayName,
  }));
}

export async function unbanMember(roomId: Room, actorId: string, targetUserId: string): Promise<void> {
  const access = await requireRoomAccess(roomId, actorId);
  if (access.room.kind !== "group") throw new HttpError(400, "Bans only apply to groups");
  if (access.role !== "owner" && access.role !== "admin") {
    throw new HttpError(403, "Only owners and admins can unban users");
  }
  await prisma.roomBan.deleteMany({ where: { roomId: access.room.id, userId: targetUserId } });
}

export async function leaveGroup(roomId: Room, userId: string): Promise<{ deletedRoom: boolean }> {
  const access = await requireRoomAccess(roomId, userId);
  const { room, role } = access;
  if (room.kind !== "group") {
    throw new HttpError(400, "You can only leave groups");
  }

  await prisma.roomMember.deleteMany({ where: { roomId: room.id, userId } });

  const remaining = await prisma.roomMember.findMany({
    where: { roomId: room.id },
    orderBy: { joinedAt: "asc" },
  });

  if (remaining.length === 0) {
    // Last member left: delete group & reclaim all disk storage!
    getHub(room.id).closeAll({ type: "room.deleted", roomId: room.id });
    await prisma.room.delete({ where: { id: room.id } });
    await deleteRoomStorage(room.id, room.avatarPath);
    return { deletedRoom: true };
  }

  if (role === "owner") {
    const successor = remaining.find((m) => m.role === "admin") ?? remaining[0];
    await prisma.$transaction([
      prisma.roomMember.update({ where: { id: successor.id }, data: { role: "owner" } }),
      prisma.room.update({ where: { id: room.id }, data: { ownerId: successor.userId } }),
    ]);
  }

  getHub(room.id).announceMembers();
  return { deletedRoom: false };
}

/** Permanently deletes a group or DM (including ALL messages, reactions, uploaded files, and group photo). */
export async function deleteRoomPermanently(roomId: Room, actorId: string): Promise<void> {
  const access = await requireRoomAccess(roomId, actorId);
  const { room, role } = access;

  if (room.kind === "lounge") {
    throw new HttpError(403, "The public Gosip Lounge cannot be deleted");
  }
  if (room.kind === "group" && role !== "owner") {
    throw new HttpError(403, "Only the group owner can delete this group");
  }
  if (room.kind === "saved") {
    // Clearing Saved Messages deletes all messages & files in Saved Messages, keeping the personal room shell
    await prisma.message.deleteMany({ where: { roomId: room.id } });
    await prisma.room.update({ where: { id: room.id }, data: { pinnedMessageId: null } });
    await deleteRoomStorage(room.id, null);
    return;
  }

  const avatar = room.avatarPath;
  getHub(room.id).closeAll({ type: "room.deleted", roomId: room.id });
  await prisma.room.delete({ where: { id: room.id } });
  await deleteRoomStorage(room.id, avatar);
}
