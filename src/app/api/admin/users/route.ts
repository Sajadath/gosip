import type { Prisma } from "@prisma/client";
import type { NextRequest } from "next/server";
import type { AdminOverviewStats } from "@/shared/chat";
import { createId } from "@/shared/id";
import { adminCreateUserSchema } from "@/shared/schemas";
import { toAdminUserSummary } from "@/server/admin";
import { assertSameOrigin, hashPassword, requireAdmin } from "@/server/auth";
import { DATA_DIR } from "@/server/config";
import { prisma } from "@/server/db";
import { handler, HttpError, json, readJson } from "@/server/http";
import { onlineUserCount } from "@/server/realtime";
import { ensureLoungeMembership, ensureSavedRoom } from "@/server/rooms";

export const dynamic = "force-dynamic";

export const GET = handler(async (request: NextRequest) => {
  await requireAdmin(request);

  const now = new Date();
  // Auto-restore expired suspensions so counts and filters stay accurate.
  await prisma.user.updateMany({
    where: { status: "suspended", suspendedUntil: { lte: now } },
    data: { status: "active", suspendedUntil: null, moderationReason: "", moderatedAt: null },
  });

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const filter = (url.searchParams.get("filter") ?? "all").trim().toLowerCase();
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(5, Number.parseInt(url.searchParams.get("pageSize") ?? "25", 10) || 25));

  const whereParts: Prisma.UserWhereInput[] = [];
  if (q) {
    const cleanQ = q.replace(/^@+/, "");
    whereParts.push({
      OR: [
        { username: { contains: cleanQ } },
        { displayName: { contains: q } },
        { bio: { contains: q } },
        { id: { contains: q } },
      ],
    });
  }
  if (filter === "active") whereParts.push({ status: "active" });
  else if (filter === "suspended") whereParts.push({ status: "suspended" });
  else if(filter==="deactivated")whereParts.push({status:"deactivated"})
  else if (filter === "banned") whereParts.push({ status: "banned" });
  else if (filter === "admins") whereParts.push({ isAdmin: true });

  const where: Prisma.UserWhereInput = whereParts.length > 0 ? { AND: whereParts } : {};

  const [
    totalFiltered,
    users,
    totalUsers,
    activeUsers,
    suspendedUsers,
    bannedUsers,
    adminUsers,
    totalMessages,
    totalRooms,
  ] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: [{ isAdmin: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        _count: {
          select: {
            messages: true,
            memberships: {where:{room:{kind:{not:"saved"}}}},
            sessions: { where: { expiresAt: { gt: now } } },
          },
        },
      },
    }),
    prisma.user.count(),
    prisma.user.count({ where: { status: "active" } }),
    prisma.user.count({ where: { status: "suspended" } }),
    prisma.user.count({ where: { status: "banned" } }),
    prisma.user.count({ where: { isAdmin: true } }),
    prisma.message.count(),
    prisma.room.count({where:{kind:{not:"saved"}}}),
  ]);

  const stats: AdminOverviewStats = {
    totalUsers,
    activeUsers,
    onlineUsers: onlineUserCount(),
    suspendedUsers,
    bannedUsers,
    adminUsers,
    totalMessages,
    totalRooms,
  };

  const isRailway = Boolean(process.env.RAILWAY_ENVIRONMENT);
  const volumePath = process.env.RAILWAY_VOLUME_MOUNT_PATH || null;

  return json({
    users: users.map(toAdminUserSummary),
    total: totalFiltered,
    page,
    pageSize,
    stats,
    storage: {
      dataDir: DATA_DIR,
      volumeMounted: Boolean(volumePath),
      volumePath,
      ephemeralWarning: isRailway && !volumePath,
    },
  });
});

export const POST = handler(async (request: NextRequest) => {
  assertSameOrigin(request);
  await requireAdmin(request);

  const input = adminCreateUserSchema.parse(await readJson(request));
  if(input.isAdmin&&(await requireAdmin(request)).kind!=="env")throw new HttpError(403,"Only root can grant admin roles")
  const existing = await prisma.user.findUnique({
    where: { username: input.username },
    select: { id: true },
  });
  if (existing) {
    throw new HttpError(409, `Username @${input.username} is already taken`);
  }

  const passwordHash = await hashPassword(input.password);
  const created = await prisma.user.create({
    data: {
      id: createId(16),
      username: input.username,
      displayName: input.displayName,
      bio: input.bio,
      passwordHash,
      isAdmin: input.isAdmin,
    },
    include: {
      _count: {
        select: { messages: true, memberships: {where:{room:{kind:{not:"saved"}}}}, sessions: true },
      },
    },
  });

  await Promise.all([ensureSavedRoom(created.id), ensureLoungeMembership(created.id)]);

  return json({ user: toAdminUserSummary(created) }, { status: 201 });
});
