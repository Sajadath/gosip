import type { NextRequest } from "next/server";
import { changePasswordSchema } from "@/shared/schemas";
import { hashPassword, requireAuth, verifyPassword } from "@/server/auth";
import { prisma } from "@/server/db";
import { handler, HttpError, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest) => {
  const { user, session } = await requireAuth(request);
  enforceRateLimit(`password:${user.id}`, 8, 15 * 60_000);

  const input = changePasswordSchema.parse(await readJson(request));
  const valid = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!valid) throw new HttpError(401, "Current password is incorrect");

  const nextHash = await hashPassword(input.newPassword);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash: nextHash } }),
    // Revoke all other sessions on password change for security
    prisma.session.deleteMany({ where: { userId: user.id, id: { not: session.id } } }),
  ]);

  return json({ ok: true });
});
