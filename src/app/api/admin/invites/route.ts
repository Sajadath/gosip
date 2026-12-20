import { requireAdmin } from "@/server/auth";
import { prisma } from "@/server/db";
import { handler, json, readJson, HttpError } from "@/server/http";
import { importLegacyCode } from "@/server/invites";
import { createId } from "@/shared/id";
import { z } from "zod";
import { Prisma } from "@prisma/client";

export const GET = handler(async (req: Request) => {
  await requireAdmin(req);
  await importLegacyCode();
  const { q, status, page } = z
    .object({
      q: z.string().trim().max(128).default(""),
      status: z.enum(["all", "active", "disabled"]).default("all"),
      page: z.coerce.number().int().min(1).max(100000).default(1),
    })
    .parse(Object.fromEntries(new URL(req.url).searchParams));
  const where: Prisma.RegistrationInviteWhereInput = {
    enabled: status === "all" ? undefined : status === "active",
    OR: q
      ? [
          { code: { contains: q } },
          { username: { contains: q.replace(/^@/, "") } },
          { displayName: { contains: q } },
        ]
      : undefined,
  };
  const [items, total, active, count] = await prisma.$transaction([
    prisma.registrationInvite.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * 15,
      take: 15,
    }),
    prisma.registrationInvite.count({ where }),
    prisma.registrationInvite.count({ where: { enabled: true } }),
    prisma.registrationInvite.count(),
  ]);
  return json({ items, total, active, count });
});
export const POST = handler(async (req: Request) => {
  const admin = await requireAdmin(req);
  await importLegacyCode();
  const { code } = z
    .object({
      code: z
        .string()
        .trim()
        .min(4)
        .max(64)
        .regex(/^[a-zA-Z0-9_-]+$/),
    })
    .parse(await readJson(req));
  const creator = admin.userId
    ? await prisma.user.findUnique({ where: { id: admin.userId }, select: { displayName: true } })
    : null;
  try {
    const result = await prisma.registrationInvite.create({
      data: {
        id: createId(16),
        code,
        username: admin.username,
        creatorId: admin.userId,
        displayName: creator?.displayName ?? admin.username,
      },
    });
    return json(result, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      throw new HttpError(409, "That invite code already exists.");
    throw e;
  }
});
export const PATCH = handler(async (req: Request) => {
  await requireAdmin(req);
  const { id, enabled } = z.object({ id: z.string(), enabled: z.boolean() }).parse(await readJson(req));
  const result = await prisma.registrationInvite.updateMany({ where: { id }, data: { enabled } });
  if (!result.count) throw new HttpError(404, "Code no longer exists.");
  return json({ ok: true });
});
export const DELETE = handler(async (req: Request) => {
  await requireAdmin(req);
  const { id } = z.object({ id: z.string().min(1) }).parse(await readJson(req));
  await prisma.registrationInvite.deleteMany({ where: { id } });
  return json({ ok: true });
});
