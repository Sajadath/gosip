import {availableRoom} from "@/server/rooms"
import { requireAuth } from "@/server/auth";
import { handler, json, readJson, HttpError } from "@/server/http";
import { requireRoomAccess } from "@/server/rooms";
import { prisma } from "@/server/db";
import { MESSAGE_INCLUDE, toMessage } from "@/server/messages";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { enforceRateLimit } from "@/server/rate-limit";

export const POST = handler(async (req: Request) => {
  const { user } = await requireAuth(req);
  const { room, pinned } = z.object({ room: z.string(), pinned: z.boolean() }).parse(await readJson(req));
  const { member } = await requireRoomAccess(room, user.id);
  await prisma.roomMember.update({ where: { id: member.id }, data: { pinnedAt: pinned ? new Date() : null } });
  return json({ ok: true });
});

export const GET = handler(async (req: Request) => {
  const { user } = await requireAuth(req);
  enforceRateLimit("history:" + user.id, 100, 60000);
  const { room, q, kind, cursor, from, since, before } = z
    .object({
      room: z.string().optional(),
      q: z.string().trim().max(150).default(""),
      kind: z.enum(["media", "files", "voice", "links", "search", "catch"]).default("search"),
      cursor: z.string().optional(),
      from: z.string().max(50).optional(),
      since: z.coerce.date().optional(),
      before: z.coerce.date().optional(),
    })
    .parse(Object.fromEntries(new URL(req.url).searchParams));
  const access = room ? await requireRoomAccess(room, user.id) : null;
  const memberships = access
    ? [access.member]
    : await prisma.roomMember.findMany({
        where: { userId: user.id, hidden: false, room: { ...availableRoom(), bans: { none: { userId: user.id } } } },
      });
  const scope: Prisma.MessageWhereInput = {
    OR: memberships.map((m) => ({ roomId: m.roomId, createdAt: m.clearedAt ? { gt: m.clearedAt } : undefined })),
  };
  if (kind === "catch") {
    if (!access || !since) throw new HttpError(400, "Missing read position");
    const after = new Date(Math.max(+since, access.member.clearedAt?.getTime() ?? 0));
    const id = access.room.id;
    const [counts] = await prisma.$queryRaw<Record<string, bigint>[]>`SELECT COUNT(*) AS messages,
 COUNT(CASE WHEN m.attachmentKind='image' THEN 1 END) AS photos,
 COUNT(CASE WHEN m.attachmentKind='video' THEN 1 END) AS videos,
 COUNT(CASE WHEN original.senderId=${user.id} THEN 1 END) AS replies,
 COUNT(CASE WHEN m.text GLOB '[[]Poll] *' THEN 1 END) AS polls,
 (SELECT COUNT(DISTINCT messageId) FROM PinActivity WHERE roomId=${id} AND createdAt>${after}) AS pinned
 FROM Message m LEFT JOIN Message original ON original.id=m.replyToId AND original.roomId=m.roomId
 WHERE m.roomId=${id} AND m.createdAt>${after} AND (m.senderId IS NULL OR m.senderId!=${user.id})`;
    const candidates = await prisma.message.findMany({
      where: {
        roomId: id,
        createdAt: { gt: after },
        NOT: { senderId: user.id },
        text: { contains: "@" + user.username },
      },
      select: { text: true },
    });
    const pattern = new RegExp(
      "(?:^|\\s)@" + user.username.replace(/[^a-z0-9_]/gi, "\\$&") + "(?![a-z0-9_])",
      "i",
    );
    return json({
      ...Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, Number(v)])),
      mentions: candidates.filter((m) => pattern.test(m.text)).length,
    });
  }
  if (!access && !q && !from) throw new HttpError(400, "Enter search text");
  const filters: Record<typeof kind, Prisma.MessageWhereInput> = {
    media: { attachmentKind: { in: ["image", "video"] } },
    voice: { attachmentKind: "audio" },
    files: { attachmentKind: "file" },
    links: { OR: ["http://", "https://", "www."].map((value) => ({ text: { contains: value } })) },
    search: {},
  };
  const rows = await prisma.message.findMany({
    where: {
      AND: [
        scope,
        filters[kind],
        q ? { OR: [{ text: { contains: q } }, { attachmentOriginalName: { contains: q } }] } : {},
        from ? { OR: [{ senderName: { contains: from } }, { sender: { username: { contains: from } } }] } : {},
        { createdAt: { lt: before, gte: since } },
      ],
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 41,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: { ...MESSAGE_INCLUDE, room: { select: { title: true } } },
  });
  return json({
    items: rows
      .slice(0, 40)
      .map((row) => ({ ...toMessage(row, row.roomId), roomId: row.roomId, title: row.room.title })),
    next: rows.length > 40 ? rows[39].id : null,
  });
});
