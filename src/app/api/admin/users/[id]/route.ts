import type { NextRequest } from "next/server";
import type { AdminUserDetail, MemberRole, RoomKind } from "@/shared/chat";
import { adminUpdateUserSchema } from "@/shared/schemas";
import { toAdminUserSummary } from "@/server/admin";
import { assertSameOrigin, hashPassword, requireManagedUser, toSessionInfo } from "@/server/auth";
import { deleteAvatarFile } from "@/server/avatars";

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
        where:{room:{kind:{not:"saved"}}},
        include: { room: { select: { id: true, title: true, kind: true } } },
        orderBy: { joinedAt: "desc" },
      },
      _count: {
        select: {
          messages: true,
          memberships: {where:{room:{kind:{not:"saved"}}}},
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
  const { id } = await params;
  await requireManagedUser(request,id)
  const detail = await loadUserDetail(id);
  if (!detail) throw new HttpError(404, "User not found");
  return json({ user: detail });
});

export const PATCH = handler(async (request: NextRequest, { params }: Context) => {
  assertSameOrigin(request);
  const { id } = await params;
  const {admin,target}=await requireManagedUser(request,id)

  const input = adminUpdateUserSchema.parse(await readJson(request));
  if(target.status==="deactivated"&&input.status==="suspended")throw new HttpError(409,"Reactivate the account before setting a timed suspension.")
  if(admin.kind!=="env"&&input.isAdmin!==undefined&&input.isAdmin!==target.isAdmin)throw new HttpError(403,"Only root can change admin roles")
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
    } else if (input.status === "banned"||input.status==="deactivated") {
      data.status = input.status;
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


  await prisma.user.update({ where: { id: target.id }, data });

  if (input.clearAvatar && target.avatarPath) {
    await deleteAvatarFile(target.avatarPath);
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
  const { id } = await params;
  const {admin}=await requireManagedUser(request,id)

  if (admin.userId !== null && id === admin.userId) {
    throw new HttpError(400, "You cannot delete your own account from the admin panel");
  }

  const deleted = await permanentlyDeleteUser(id);
  if (!deleted) throw new HttpError(404, "User not found");

  return json({ ok: true });
});
