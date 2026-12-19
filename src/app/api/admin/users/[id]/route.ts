import type { NextRequest } from "next/server";
import type { AdminUserDetail, MemberRole, RoomKind } from "@/shared/chat";
import { adminUpdateUserSchema } from "@/shared/schemas";
import { toAdminUserSummary } from "@/server/admin";
import { assertSameOrigin, hashPassword, requireAdmin, toSessionInfo } from "@/server/auth";
import { deleteAvatarFile } from "@/server/avatars";
import { deleteBackgroundFile } from "@/server/backgrounds";
import { prisma } from "@/server/db";
import { handler, HttpError, json, readJson } from "@/server/http";
import { disconnectUserEverywhere, getHub } from "@/server/realtime";
import { permanentlyDeleteUser } from "@/server/users";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

async function loadUserDetail(userId: string): Promise<AdminUserDetail | null> {
  const now = new Date();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      sessions: {
        where: { expiresAt: { gt: now } },
        orderBy: { lastUsedAt: "desc" },
      },
      memberships: {
        include: { room: { select: { id: true, title: true, kind: true } } },
        orderBy: { joinedAt: "desc" },
      },
      _count: {
        select: {
          messages: true,
          memberships: true,
          sessions: { where: { expiresAt: { gt: now } } },
          reactions: true,
          bansReceived: true,
        },
      },
    },
  });

  if (!user) return null;

  const summary = toAdminUserSummary(user);
  return {
    ...summary,
    sessions: user.sessions.map((s) => toSessionInfo(s, "")),
    memberships: user.memberships.map((m) => ({
      roomId: m.room.id,
      title: m.room.title,
      kind: m.room.kind as RoomKind,
      role: (m.role === "owner" || m.role === "admin" ? m.role : "member") as MemberRole,
      joinedAt: m.joinedAt.toISOString(),
    })),
    counts: {
      messages: user._count.messages,
      rooms: user._count.memberships,
      sessions: user._count.sessions,
      reactions: user._count.reactions,
      bansReceived: user._count.bansReceived,
    },
  };
}

export const GET = handler(async (request: NextRequest, { params }: Context) => {
  await requireAdmin(request);
  const { id } = await params;
  const detail = await loadUserDetail(id);
  if (!detail) throw new HttpError(404, "User not found");
  return json({ user: detail });
});

export const PATCH = handler(async (request: NextRequest, { params }: Context) => {
  assertSameOrigin(request);
  const admin = await requireAdmin(request);
  const { id } = await params;

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) throw new HttpError(404, "User not found");

  const input = adminUpdateUserSchema.parse(await readJson(request));
  const isSelf = admin.userId !== null && target.id === admin.userId;

  // Prevent locking yourself out when acting as a promoted user account
  if (isSelf && input.status && input.status !== "active") {
    throw new HttpError(400, "You cannot suspend or ban your own account");
  }
  if (isSelf && input.isAdmin === false && admin.userId) {
    const otherAdmins = await prisma.user.count({ where: { isAdmin: true, id: { not: admin.userId } } });
    if (otherAdmins === 0) {
      throw new HttpError(400, "You cannot remove admin privileges from the only admin");
    }
  }

  if (input.username && input.username !== target.username) {
    const taken = await prisma.user.findUnique({ where: { username: input.username }, select: { id: true } });
    if (taken && taken.id !== target.id) {
      throw new HttpError(409, `Username @${input.username} is already taken`);
    }
  }

  const data: Record<string, unknown> = {};
  if (input.username !== undefined) data.username = input.username;
  if (input.displayName !== undefined) data.displayName = input.displayName;
  if (input.bio !== undefined) data.bio = input.bio;
  if (input.isAdmin !== undefined) data.isAdmin = input.isAdmin;

  let shouldRevokeSessions = false;

  if (input.newPassword) {
    data.passwordHash = await hashPassword(input.newPassword);
    if (input.revokeSessionsOnPasswordChange && !isSelf) {
      shouldRevokeSessions = true;
    }
  }

  if (input.status !== undefined) {
    if (input.status === "active") {
      data.status = "active";
      data.suspendedUntil = null;
      data.moderationReason = "";
      data.moderatedAt = null;
    } else if (input.status === "banned") {
      data.status = "banned";
      data.suspendedUntil = null;
      data.moderationReason = input.moderationReason ?? target.moderationReason ?? "";
      data.moderatedAt = new Date();
      shouldRevokeSessions = true;
    } else if (input.status === "suspended") {
      let until: Date | null = null;
      if (input.suspendMinutes) {
        until = new Date(Date.now() + input.suspendMinutes * 60_000);
      } else if (input.suspendedUntil) {
        until = new Date(input.suspendedUntil);
      }
      if (until && until.getTime() <= Date.now()) {
        throw new HttpError(400, "Suspension end time must be in the future");
      }
      data.status = "suspended";
      data.suspendedUntil = until;
      data.moderationReason = input.moderationReason ?? target.moderationReason ?? "";
      data.moderatedAt = new Date();
      shouldRevokeSessions = true;
    }
  } else if (input.moderationReason !== undefined) {
    data.moderationReason = input.moderationReason;
  }

  if (input.clearAvatar) {
    data.avatarPath = null;
  }
  if (input.chatBgPreset !== undefined) {
    data.chatBgPreset = input.chatBgPreset;
  }
  if (input.chatBgBlur !== undefined) {
    data.chatBgBlur = input.chatBgBlur;
  }
  if (input.chatBgDim !== undefined) {
    data.chatBgDim = input.chatBgDim;
  }
  if (input.clearChatBg) {
    data.chatBgPath = null;
    if (!input.chatBgPreset || input.chatBgPreset === "custom") {
      data.chatBgPreset = "default";
    }
  }

  await prisma.user.update({ where: { id: target.id }, data });

  if (input.clearAvatar && target.avatarPath) {
    await deleteAvatarFile(target.avatarPath);
  }
  if (input.clearChatBg && target.chatBgPath) {
    await deleteBackgroundFile(target.chatBgPath);
  }

  if (shouldRevokeSessions) {
    await prisma.session.deleteMany({ where: { userId: target.id } });
    disconnectUserEverywhere(target.id);
  }

  // Broadcast live member updates if profile fields changed
  if (input.displayName !== undefined || input.username !== undefined || input.bio !== undefined || input.clearAvatar) {
    const memberships = await prisma.roomMember.findMany({
      where: { userId: target.id },
      select: { roomId: true },
    });
    for (const m of memberships) getHub(m.roomId).announceMembers();
  }

  const detail = await loadUserDetail(target.id);
  return json({ user: detail });
});

export const DELETE = handler(async (request: NextRequest, { params }: Context) => {
  assertSameOrigin(request);
  const admin = await requireAdmin(request);
  const { id } = await params;

  if (admin.userId !== null && id === admin.userId) {
    throw new HttpError(400, "You cannot delete your own account from the admin panel");
  }

  const deleted = await permanentlyDeleteUser(id);
  if (!deleted) throw new HttpError(404, "User not found");

  return json({ ok: true });
});
