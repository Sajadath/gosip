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
  type RoomJoinPreview,
  type RoomKind,
} from "@/shared/chat";
import { createId } from "@/shared/id";
import { hashPassword, toPublicUser, verifyPassword } from "./auth";
import { deleteAvatarFile } from "./avatars";
import { avatarUrl } from "./config";
import { ensureDbReady, prisma } from "./db";
import { HttpError } from "./http";
import { getHub, isUserOnline, publishToUser } from "./realtime";
import { deleteRoomStorage } from "./storage-cleanup";

const FOREVER_MUTE_DATE = new Date("9999-12-31T00:00:00.000Z");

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

export function toLastPreview(msg: {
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
  const membership = await prisma.roomMember.findUnique({
    where: { roomId_userId: { roomId: room.id, userId: viewerId } },
  });
  const clearedFilter = membership?.clearedAt ? { createdAt: { gt: membership.clearedAt } } : {};

  const [memberCount, owner, pinned, lastMsg, dmOther] = await Promise.all([
    prisma.roomMember.count({ where: { roomId: room.id } }),
    room.ownerId
      ? prisma.user.findUnique({ where: { id: room.ownerId }, select: { id: true, displayName: true } })
      : null,
    room.pinnedMessageId
      ? prisma.message.findFirst({
          where: { id: room.pinnedMessageId, roomId: room.id, ...clearedFilter },
          select: { id: true, senderName: true, text: true, attachmentKind: true, attachmentVoice: true },
        })
      : null,
    prisma.message.findFirst({
      where: { roomId: room.id, ...clearedFilter },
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
  const role = membership ? asRole(membership.role) : undefined;
  const peer = dmOther?.user ? toPublicUser(dmOther.user, isUserOnline(dmOther.user.id)) : null;

  const now = Date.now();
  const mutedUntil =
    membership?.mutedUntil && membership.mutedUntil.getTime() > now ? membership.mutedUntil.toISOString() : null;
  const muted = Boolean(mutedUntil);

  let unreadCount = 0;
  let unreadMentionIds: string[] = [];
  const effectiveReadAt = membership
    ? membership.clearedAt && membership.clearedAt > membership.lastReadAt
      ? membership.clearedAt
      : membership.lastReadAt
    : null;

  if (membership && effectiveReadAt && kind !== "saved" && lastMsg) {
    if (lastMsg.createdAt > effectiveReadAt) {
      unreadCount = await prisma.message.count({
        where: {
          roomId: room.id,
          createdAt: { gt: effectiveReadAt },
          OR: [{ senderId: null }, { senderId: { not: viewerId } }],
        },
      });

      // Collect unread messages that explicitly @mention the viewer (groups & lounge)
      if (unreadCount > 0 && (kind === "group" || kind === "lounge")) {
        const viewer = await prisma.user.findUnique({
          where: { id: viewerId },
          select: { username: true },
        });
        if (viewer?.username) {
          const candidates = await prisma.message.findMany({
            where: {
              roomId: room.id,
              createdAt: { gt: effectiveReadAt },
              OR: [{ senderId: null }, { senderId: { not: viewerId } }],
              text: { contains: `@${viewer.username}` },
            },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            select: { id: true, text: true },
            take: 100,
          });
          const escaped = viewer.username.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          const pattern = new RegExp(`(?:^|\\s)@${escaped}(?=\\b|\\s|$)`, "i");
          unreadMentionIds = candidates.filter((c) => pattern.test(c.text)).map((c) => c.id);
        }
      }
    }
  }

  const canAddMembers =
    kind === "group"
      ? role === "owner" || role === "admin" || room.allowMemberAdd || Boolean(membership?.canAddMembers)
      : false;

  return {
    id: room.id,
    kind,
    title: kind === "dm" && peer ? peer.displayName : room.title,
    description: kind === "dm" && peer ? peer.bio : room.description,
    avatarUrl: kind === "dm" && peer ? peer.avatarUrl : avatarUrl(room.avatarPath),
    href: roomHref(room.id),
    inviteCode: kind === "group" ? room.inviteCode : null,
    myRole: role,
    memberCount,
    onlineCount: getHub(room.id).onlineCount(),
    pinnedMessage: toPinnedPreview(pinned),
    peer,
    lastMessage: toLastPreview(lastMsg),
    hasPassword: kind === "group" ? Boolean(room.passwordHash) : false,
    allowMemberAdd: kind === "group" ? room.allowMemberAdd : false,
    canAddMembers,
    muted,
    mutedUntil,
    unreadCount,
    pinnedAt:membership?.pinnedAt?.toISOString()??null,
    myLastReadAt: effectiveReadAt ? effectiveReadAt.toISOString() : null,
    unreadMentionIds,
    createdAt: room.createdAt.toISOString(),
    updatedAt: room.updatedAt.toISOString(),
    createdBy: owner ? { id: owner.id, name: owner.displayName } : null,
  };
}

/** Pushes personalized room.upsert updates to every member of a room over the global user SSE stream. */
export async function broadcastRoomUpsertToMembers(
  room: PrismaRoom,
  memberIds?: string[],
  options: { addedBy?: string; isNew?: boolean } = {},
) {
  const ids =
    memberIds ??
    (
      await prisma.roomMember.findMany({
        where: { roomId: room.id },
        select: { userId: true },
      })
    ).map((m) => m.userId);

  await Promise.all(
    ids.map(async (uid) => {
      try {
        const info = await buildRoomInfo(room, uid);
        publishToUser(uid, {
          type: "inbox.room.upsert",
          room: info,
          ...(options.addedBy ? { addedBy: options.addedBy } : {}),
          ...(options.isNew ? { isNew: true } : {}),
        });
      } catch {
        // ignore individual delivery failures
      }
    }),
  );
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
export function availableRoom(){
 return {deactivated:false,OR:[{suspendedUntil:null},{suspendedUntil:{lte:new Date()}}]}
}
function assertRoomAvailable(room:PrismaRoom){
 if(room.deactivated)throw new HttpError(403,"This room is deactivated.")
 if(room.suspendedUntil&&room.suspendedUntil>new Date())throw new HttpError(403,"This room is temporarily suspended.")
}

export async function listUserRooms(userId: string): Promise<RoomInfo[]> {
  await ensureDbReady();
  await Promise.all([ensureSavedRoom(userId), ensureLoungeMembership(userId)]);

  const memberships = await prisma.roomMember.findMany({
    where: {
      userId,
      hidden: false,
      room: {
        AND:availableRoom(),
        OR: [{ kind: { not: "dm" } }, { messages: { some: {} } }],
      },
    },
    include: { room: true },
  });

  const infos = await Promise.all(memberships.map((m) => buildRoomInfo(m.room, userId)));
  return infos.sort((a, b) => {
    const aTime = a.lastMessage?.createdAt ?? a.updatedAt ?? a.createdAt ?? "";
    const bTime = b.lastMessage?.createdAt ?? b.updatedAt ?? b.createdAt ?? "";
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

async function resolveRoomByIdOrCode(roomIdOrCode: string) {
  let room = await prisma.room.findUnique({ where: { id: roomIdOrCode } });
  let matchedByInvite = false;

  if (!room && ROOM_CODE_PATTERN.test(roomIdOrCode)) {
    room = await prisma.room.findUnique({ where: { inviteCode: roomIdOrCode } });
    matchedByInvite = !!room;
  }

  return { room, matchedByInvite };
}

async function buildJoinPreview(room: PrismaRoom): Promise<RoomJoinPreview> {
  const memberCount = await prisma.roomMember.count({ where: { roomId: room.id } });
  return {
    id: room.id,
    title: room.title,
    description: room.description || undefined,
    avatarUrl: avatarUrl(room.avatarPath),
    memberCount,
    hasPassword: Boolean(room.passwordHash),
    inviteCode: room.inviteCode ?? room.id,
  };
}

/**
 * Resolves a room by ID or group inviteCode, verifies ban & membership rules,
 * auto-joins Lounge or unprotected invite-link visitors when allowed, and returns access context.
 * Password-protected groups NEVER auto-join without verifying the password via joinGroupWithPassword().
 */
export async function requireRoomAccess(
  roomIdOrCode: string,
  userId: string,
  options: { allowInviteJoin?: boolean } = {},
): Promise<RoomAccessContext> {
  await ensureDbReady();

  const { room, matchedByInvite } = await resolveRoomByIdOrCode(roomIdOrCode);
  if (!room) throw new HttpError(404, "Room not found");
  assertRoomAvailable(room)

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
    if (room.kind === "lounge") {
      member = await prisma.roomMember.create({
        data: { id: createId(16), roomId: room.id, userId, role: "member" },
      });
      getHub(room.id).announceMembers();
    } else if (room.kind === "group" && options.allowInviteJoin && (matchedByInvite || room.inviteCode === roomIdOrCode)) {
      if (room.passwordHash) {
        const preview = await buildJoinPreview(room);
        throw new HttpError(403, "This private room requires a password to join", "PASSWORD_REQUIRED", { preview });
      }
      member = await prisma.roomMember.create({
        data: { id: createId(16), roomId: room.id, userId, role: "member" },
      });
      getHub(room.id).announceMembers();
      void broadcastRoomUpsertToMembers(room, [userId]);
    } else {
      throw new HttpError(403, "You are not a member of this room");
    }
  }

  const info = await buildRoomInfo(room, userId);
  return { room, member, role: asRole(member.role), info };
}

/** Verifies password (if required) and enrolls a user into a private group by invite code or id. */
export async function joinGroupWithPassword(
  codeOrId: string,
  userId: string,
  password?: string,
): Promise<RoomInfo> {
  await ensureDbReady();
  const { room } = await resolveRoomByIdOrCode(codeOrId);
  if (!room || room.kind !== "group") {
    throw new HttpError(404, "Group not found");
  }
  assertRoomAvailable(room)

  const ban = await prisma.roomBan.findUnique({
    where: { roomId_userId: { roomId: room.id, userId } },
  });
  if (ban) {
    throw new HttpError(
      403,
      ban.reason ? `You were banned from this group: ${ban.reason}` : "You were banned from this group",
    );
  }

  const existingMember = await prisma.roomMember.findUnique({
    where: { roomId_userId: { roomId: room.id, userId } },
  });
  if (existingMember) {
    return buildRoomInfo(room, userId);
  }

  if (room.passwordHash) {
    if (!password) {
      const preview = await buildJoinPreview(room);
      throw new HttpError(403, "Password required to join this private room", "PASSWORD_REQUIRED", { preview });
    }
    const valid = await verifyPassword(password, room.passwordHash);
    if (!valid) {
      const preview = await buildJoinPreview(room);
      throw new HttpError(403, "Incorrect room password", "INVALID_ROOM_PASSWORD", { preview });
    }
  }

  await prisma.roomMember.create({
    data: { id: createId(16), roomId: room.id, userId, role: "member" },
  });
  getHub(room.id).announceMembers();

  const info = await buildRoomInfo(room, userId);
  publishToUser(userId, { type: "inbox.room.upsert", room: info });
  return info;
}

export async function createGroup({
  title,
  description,
  password,
  allowMemberAdd,
  memberUsernames,
  creator,
}: {
  title: string;
  description?: string;
  password: string;
  allowMemberAdd?: boolean;
  memberUsernames?: string[];
  creator: User;
}): Promise<RoomInfo> {
  await ensureDbReady();

  const passwordHash = await hashPassword(password);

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
        passwordHash,
        allowMemberAdd: Boolean(allowMemberAdd),
        members: {
          create: [
            { id: createId(16), userId: creator.id, role: "owner", canAddMembers: true },
            ...extraUsers.map((u) => ({
              id: createId(16),
              userId: u.id,
              role: "member",
              canAddMembers: false,
              lastReadAt: new Date(0),
            })),
          ],
        },
      },
    });

    const creatorInfo = await buildRoomInfo(room, creator.id);
    publishToUser(creator.id, { type: "inbox.room.upsert", room: creatorInfo });
    if (extraUsers.length > 0) {
      await broadcastRoomUpsertToMembers(
        room,
        extraUsers.map((u) => u.id),
        { addedBy: creator.displayName, isNew: true },
      );
    }
    return creatorInfo;
  }

  throw new HttpError(500, "Could not allocate a group code");
}

/** Looks up an existing visible DM room without creating one in the database. */
export async function findExistingDm(viewerId: string, targetUserId: string): Promise<RoomInfo | null> {
  await ensureDbReady();
  if (viewerId === targetUserId) return ensureSavedRoom(viewerId);

  const dmKey = [viewerId, targetUserId].sort().join(":");
  const room = await prisma.room.findUnique({ where: { dmKey } });
  if (!room) return null;
  assertRoomAvailable(room)

  const membership = await prisma.roomMember.findUnique({
    where: { roomId_userId: { roomId: room.id, userId: viewerId } },
  });
  if (!membership || membership.hidden) return null;

  const messageCount = await prisma.message.count({
    where: {
      roomId: room.id,
      ...(membership.clearedAt ? { createdAt: { gt: membership.clearedAt } } : {}),
    },
  });
  if (messageCount === 0) return null;

  return buildRoomInfo(room, viewerId);
}

/** Persists (or retrieves & unhides) a DM room between viewerId and targetUserId. Should only be called when sending a message. */
export async function getOrCreateDm(viewerId: string, targetUserId: string): Promise<RoomInfo> {
  await ensureDbReady();
  if (viewerId === targetUserId) return ensureSavedRoom(viewerId);

  const target = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!target) throw new HttpError(404, "User not found");

  const dmKey = [viewerId, targetUserId].sort().join(":");
  let room = await prisma.room.findUnique({ where: { dmKey } });
  if(room)assertRoomAvailable(room)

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
            { id: createId(16), userId: targetUserId, role: "member", lastReadAt: new Date(0) },
          ],
        },
      },
    });
  } else {
    // Ensure both participants are members and unhide for the sender (preserving clearedAt history boundary)
    await Promise.all([
      prisma.roomMember.upsert({
        where: { roomId_userId: { roomId: room.id, userId: viewerId } },
        update: { hidden: false },
        create: { id: createId(16), roomId: room.id, userId: viewerId, role: "member" },
      }),
      prisma.roomMember.upsert({
        where: { roomId_userId: { roomId: room.id, userId: targetUserId } },
        update: {},
        create: { id: createId(16), roomId: room.id, userId: targetUserId, role: "member", lastReadAt: new Date(0) },
      }),
    ]);
  }

  return buildRoomInfo(room, viewerId);
}

export async function updateGroup(
  roomId: Room,
  actorId: string,
  patch: {
    title?: string;
    description?: string;
    pinnedMessageId?: string | null;
    resetInviteCode?: boolean;
    password?: string;
    allowMemberAdd?: boolean;
  },
): Promise<RoomInfo> {
  const access = await requireRoomAccess(roomId, actorId);
  const { room, role } = access;

  if (room.kind === "group") {
    if (role !== "owner" && role !== "admin") {
      throw new HttpError(403, "Only group owners and admins can edit group settings");
    }
  } else if (room.kind === "saved") {
    if (
      patch.title !== undefined ||
      patch.description !== undefined ||
      patch.resetInviteCode ||
      patch.password !== undefined ||
      patch.allowMemberAdd !== undefined
    ) {
      throw new HttpError(400, "Only pinned messages can be updated in Saved Messages");
    }
  } else if (room.kind === "dm") {
    if (
      patch.title !== undefined ||
      patch.description !== undefined ||
      patch.resetInviteCode ||
      patch.password !== undefined ||
      patch.allowMemberAdd !== undefined
    ) {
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

  const nextPasswordHash = patch.password !== undefined ? await hashPassword(patch.password) : undefined;

  const updated = await prisma.room.update({
    where: { id: room.id },
    data: {
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.description !== undefined ? { description: patch.description.trim() } : {}),
      ...(patch.pinnedMessageId !== undefined ? { pinnedMessageId: patch.pinnedMessageId } : {}),
      ...(patch.pinnedMessageId && patch.pinnedMessageId!==room.pinnedMessageId ? {pins:{create:{messageId:patch.pinnedMessageId}}}:{}),
      ...(nextInviteCode !== undefined ? { inviteCode: nextInviteCode } : {}),
      ...(nextPasswordHash !== undefined ? { passwordHash: nextPasswordHash } : {}),
      ...(patch.allowMemberAdd !== undefined ? { allowMemberAdd: patch.allowMemberAdd } : {}),
    },
  });

  const info = await buildRoomInfo(updated, actorId);
  getHub(room.id).publish({ type: "room.updated", room: info });
  await broadcastRoomUpsertToMembers(updated);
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
  await broadcastRoomUpsertToMembers(updated);
  return info;
}

export async function addMemberToGroup(roomId: Room, actorId: string, targetUser: User): Promise<void> {
  const access = await requireRoomAccess(roomId, actorId);
  if (access.room.kind !== "group") {
    throw new HttpError(400, "Members can only be added to groups");
  }

  const isStaff = access.role === "owner" || access.role === "admin";
  const hasAddPermission = isStaff || access.room.allowMemberAdd || access.member.canAddMembers;
  if (!hasAddPermission) {
    throw new HttpError(403, "You don't have permission to add people to this room");
  }

  const existingBan = await prisma.roomBan.findUnique({
    where: { roomId_userId: { roomId: access.room.id, userId: targetUser.id } },
  });
  if (existingBan && !isStaff) {
    throw new HttpError(403, "This user is banned from this group");
  }

  await prisma.$transaction([
    ...(isStaff ? [prisma.roomBan.deleteMany({ where: { roomId: access.room.id, userId: targetUser.id } })] : []),
    prisma.roomMember.upsert({
      where: { roomId_userId: { roomId: access.room.id, userId: targetUser.id } },
      update: {},
      create: {
        id: createId(16),
        roomId: access.room.id,
        userId: targetUser.id,
        role: "member",
        canAddMembers: false,
        lastReadAt: new Date(0),
      },
    }),
  ]);

  const actor = await prisma.user.findUnique({ where: { id: actorId }, select: { displayName: true } });
  getHub(access.room.id).announceMembers();
  await broadcastRoomUpsertToMembers(access.room, [targetUser.id], {
    addedBy: actor?.displayName,
    isNew: true,
  });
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
  publishToUser(targetUserId, {
    type: "inbox.room.removed",
    roomId: access.room.id,
    banned: options.ban,
    reason: options.reason || undefined,
    roomTitle: access.room.title,
  });
  hub.announceMembers();
}

export async function updateMemberPermissions(
  roomId: Room,
  actorId: string,
  targetUserId: string,
  patch: { role?: "admin" | "member"; canAddMembers?: boolean },
): Promise<void> {
  const access = await requireRoomAccess(roomId, actorId);
  if (access.room.kind !== "group") {
    throw new HttpError(400, "Member permissions only apply to groups");
  }
  if (actorId === targetUserId) {
    throw new HttpError(400, "You cannot change your own role or permissions");
  }

  const existing = await prisma.roomMember.findUnique({
    where: { roomId_userId: { roomId: access.room.id, userId: targetUserId } },
  });
  if (!existing) throw new HttpError(404, "Member not found in this group");

  const targetRole = asRole(existing.role);
  if (targetRole === "owner") {
    throw new HttpError(403, "Owner permissions cannot be modified");
  }

  if (patch.role !== undefined && access.role !== "owner") {
    throw new HttpError(403, "Only the group owner can manage admin roles");
  }
  if (patch.canAddMembers !== undefined) {
    if (access.role !== "owner" && !(access.role === "admin" && targetRole === "member")) {
      throw new HttpError(403, "Only owners and admins can manage add-member permissions");
    }
  }

  await prisma.roomMember.update({
    where: { id: existing.id },
    data: {
      ...(patch.role !== undefined ? { role: patch.role } : {}),
      ...(patch.canAddMembers !== undefined ? { canAddMembers: patch.canAddMembers } : {}),
    },
  });

  getHub(access.room.id).announceMembers();
  void broadcastRoomUpsertToMembers(access.room, [targetUserId]);
}

export async function markRoomRead(roomId: Room, userId: string): Promise<string> {
  const access = await requireRoomAccess(roomId, userId);
  const now = new Date();
  await prisma.roomMember.update({
    where: { id: access.member.id },
    data: { lastReadAt: now },
  });
  const iso = now.toISOString();
  getHub(access.room.id).publish({ type: "room.read", userId, lastReadAt: iso });
  publishToUser(userId, { type: "inbox.room.read", roomId: access.room.id, lastReadAt: iso });
  return iso;
}

export async function setRoomMute(
  roomId: Room,
  userId: string,
  muted: boolean,
  durationMinutes?: number | null,
): Promise<{ muted: boolean; mutedUntil: string | null }> {
  const access = await requireRoomAccess(roomId, userId);
  const mutedUntilDate = !muted
    ? null
    : durationMinutes
      ? new Date(Date.now() + durationMinutes * 60_000)
      : FOREVER_MUTE_DATE;

  await prisma.roomMember.update({
    where: { id: access.member.id },
    data: { mutedUntil: mutedUntilDate },
  });

  const mutedUntil = mutedUntilDate ? mutedUntilDate.toISOString() : null;
  publishToUser(userId, { type: "inbox.room.muted", roomId: access.room.id, muted, mutedUntil });
  return { muted, mutedUntil };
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

export async function leaveGroup(
  roomId: Room,
  userId: string,
  options: { deleteForEveryone?: boolean } = {},
): Promise<{ deletedRoom: boolean }> {
  const access = await requireRoomAccess(roomId, userId);
  const { room, role } = access;
  if (room.kind !== "group") {
    throw new HttpError(400, "You can only leave groups");
  }

  if (options.deleteForEveryone) {
    if (role !== "owner") {
      throw new HttpError(403, "Only the group owner can delete this group for everyone");
    }
    await deleteRoomPermanently(roomId, userId, "both");
    return { deletedRoom: true };
  }

  await prisma.roomMember.deleteMany({ where: { roomId: room.id, userId } });
  publishToUser(userId, { type: "inbox.room.deleted", roomId: room.id });

  const remaining = await prisma.roomMember.findMany({
    where: { roomId: room.id },
    orderBy: { joinedAt: "asc" },
  });

  if (remaining.length === 0) {
    getHub(room.id).closeAll({ type: "room.deleted", roomId: room.id });
    await prisma.room.delete({ where: { id: room.id } });
    await deleteRoomStorage(room.id, room.avatarPath);
    return { deletedRoom: true };
  }

  if (role === "owner") {
    const successor = remaining.find((m) => m.role === "admin") ?? remaining[0];
    await prisma.$transaction([
      prisma.roomMember.update({ where: { id: successor.id }, data: { role: "owner", canAddMembers: true } }),
      prisma.room.update({ where: { id: room.id }, data: { ownerId: successor.userId } }),
    ]);
    void broadcastRoomUpsertToMembers(room, [successor.userId]);
  }

  getHub(room.id).announceMembers();
  return { deletedRoom: false };
}

/**
 * Deletes a chat:
 * - For DMs: scope="me" hides the chat and clears history only for the actor (reclaiming storage automatically if both delete);
 *   scope="both" permanently deletes the DM, all messages, and disk files for both participants.
 * - For groups: scope="both" (owner only) permanently deletes the group for everyone; scope="me" leaves the group.
 * - For Saved Messages: clears all messages and uploaded files while keeping the Saved Messages shell.
 */
export async function deleteRoomPermanently(
  roomId: Room,
  actorId: string,
  scope: "me" | "both" = "both",
): Promise<{ scope: "me" | "both"; purged: boolean }> {
  const access = await requireRoomAccess(roomId, actorId);
  const { room, role } = access;

  if (room.kind === "lounge") {
    throw new HttpError(403, "The public Gosip Lounge cannot be deleted");
  }

  if (room.kind === "saved") {
    await prisma.message.deleteMany({ where: { roomId: room.id } });
    await prisma.room.update({ where: { id: room.id }, data: { pinnedMessageId: null } });
    await deleteRoomStorage(room.id, null);
    return { scope: "me", purged: true };
  }

  if (room.kind === "group") {
    if (scope === "me") {
      const { deletedRoom } = await leaveGroup(roomId, actorId);
      return { scope: "me", purged: deletedRoom };
    }
    if (role !== "owner") {
      throw new HttpError(403, "Only the group owner can delete this group for everyone");
    }
  }

  if (room.kind === "dm" && scope === "me") {
    const now = new Date();
    await prisma.roomMember.update({
      where: { id: access.member.id },
      data: { hidden: true, clearedAt: now, lastReadAt: now },
    });

    getHub(room.id).disconnectUser(actorId, { type: "room.deleted", roomId: room.id });
    publishToUser(actorId, { type: "inbox.room.deleted", roomId: room.id });

    // If BOTH participants have now deleted the DM for themselves, purge the room and free disk storage!
    const allMembers = await prisma.roomMember.findMany({ where: { roomId: room.id } });
    const everyoneHidden = allMembers.length > 0 && allMembers.every((m) => m.hidden);
    if (everyoneHidden) {
      const latest = await prisma.message.findFirst({
        where: { roomId: room.id },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { createdAt: true },
      });
      const allClearedLatest =
        !latest || allMembers.every((m) => m.clearedAt && m.clearedAt >= latest.createdAt);
      if (allClearedLatest) {
        const avatar = room.avatarPath;
        getHub(room.id).closeAll({ type: "room.deleted", roomId: room.id });
        await prisma.room.delete({ where: { id: room.id } });
        await deleteRoomStorage(room.id, avatar);
        return { scope: "me", purged: true };
      }
    }

    return { scope: "me", purged: false };
  }

  const members = await prisma.roomMember.findMany({
    where: { roomId: room.id },
    select: { userId: true },
  });

  const avatar = room.avatarPath;
  getHub(room.id).closeAll({ type: "room.deleted", roomId: room.id });
  await prisma.room.delete({ where: { id: room.id } });
  await deleteRoomStorage(room.id, avatar);

  for (const m of members) {
    publishToUser(m.userId, { type: "inbox.room.deleted", roomId: room.id });
  }
  return { scope: "both", purged: true };
}
