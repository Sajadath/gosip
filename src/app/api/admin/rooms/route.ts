import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { prisma } from "@/server/db";
import { handler, HttpError, json, readJson } from "@/server/http";
import { availableRoom, broadcastRoomUpsertToMembers } from "@/server/rooms";
import { updateRoomSchema } from "@/shared/schemas";
import { getHub, publishToUsers } from "@/server/realtime";
import { deleteRoomStorage } from "@/server/storage-cleanup";
import type { Prisma } from "@prisma/client";

export const GET = handler(async (req: Request) => {
  await requireAdmin(req);
  const { page, q, status, kind } = z
    .object({
      page: z.coerce.number().int().min(1).max(100000).default(1),
      q: z.string().trim().max(120).default(""),
      status: z.enum(["active", "suspended", "deactivated", "all"]).default("all"),
      kind: z.enum(["group", "lounge", "dm", "all"]).default("all"),
    })
    .parse(Object.fromEntries(new URL(req.url).searchParams));
  const match = { contains: q };
  const where: Prisma.RoomWhereInput = {
    kind: kind === "all" ? {not:"saved"} : kind,
    AND:
      status === "active"
        ? availableRoom()
        : status === "deactivated"
          ? { deactivated: true }
          : status === "suspended"
            ? { suspendedUntil: { gt: new Date() } }
            : undefined,
    OR: q
      ? [
          { title: match },
          { id: match },
          { owner: { username: match } },
          { kind: "dm", members: { some: { user: { username: match } } } },
        ]
      : undefined,
  };
  const [rows, total] = await prisma.$transaction([
    prisma.room.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 20,
      skip: (page - 1) * 20,
      select: {
        id: true,
        title: true,
        kind: true,
        description: true,
        allowMemberAdd: true,
        deactivated: true,
        suspendedUntil: true,
        owner: { select: { username: true } },
        _count: { select: { members: true, messages: true } },
      },
    }),
    prisma.room.count({ where }),
  ]);
  const participants = await prisma.roomMember.findMany({
    where: { roomId: { in: rows.filter((r) => r.kind === "dm").map((r) => r.id) } },
    select: { roomId: true, user: { select: { username: true } } },
  });
  return json({
    total,
    items: rows.map((r) => ({
      ...r,
      title:
        r.kind === "dm"
          ? participants
              .filter((m) => m.roomId === r.id)
              .map((m) => "@" + m.user.username)
              .join(" / ") || r.title
          : r.title,
      status: r.deactivated
        ? "deactivated"
        : r.suspendedUntil && r.suspendedUntil > new Date()
          ? "suspended"
          : "active",
    })),
  });
});

const mutation = z.discriminatedUnion("action", [
  updateRoomSchema
    .pick({ title: true, description: true, allowMemberAdd: true })
    .extend({ action: z.literal("edit"), title: updateRoomSchema.shape.title.unwrap() }),
  z.object({ action: z.literal("suspend"), minutes: z.number().int().min(1).max(525600) }),
  z.object({ action: z.enum(["activate", "deactivate", "delete"]) }),
]);
export const POST = handler(async (req: Request) => {
  await requireAdmin(req);
  const { id, change } = z.object({ id: z.string().min(1), change: mutation }).parse(await readJson(req));
  const room = await prisma.room.findUnique({ where: { id } });
  if (!room) throw new HttpError(404, "Room not found");
  if (room.kind === "saved" || (room.kind === "lounge" && change.action === "delete"))
    throw new HttpError(403, "This built-in room is protected.");
  if (change.action === "edit" && room.kind === "dm")
    throw new HttpError(400, "Direct chat names come from their participants.");
  const close = async () => {
    const members = await prisma.roomMember.findMany({ where: { roomId: id }, select: { userId: true } });
    getHub(id).closeAll({ type: "room.deleted", roomId: id });
    publishToUsers(
      members.map((m) => m.userId),
      { type: "inbox.room.deleted", roomId: id },
    );
  };
  if (change.action === "delete") {
    await close();
    await prisma.room.delete({ where: { id } });
    await deleteRoomStorage(id, room.avatarPath);
  } else {
    const updated = await prisma.room.update({
      where: { id },
      data:
        change.action === "edit"
          ? {
              title: change.title,
              description: change.description,
              allowMemberAdd: room.kind === "group" ? change.allowMemberAdd : undefined,
            }
          : {
              deactivated: change.action === "deactivate",
              suspendedUntil: change.action === "suspend" ? new Date(Date.now() + change.minutes * 60000) : null,
            },
    });
    if (updated.deactivated || (updated.suspendedUntil && updated.suspendedUntil > new Date())) await close();
    else await broadcastRoomUpsertToMembers(updated);
  }
  return json({ ok: true });
});
