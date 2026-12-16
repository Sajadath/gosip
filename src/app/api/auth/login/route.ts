import type { NextRequest } from "next/server";
import { loginSchema } from "@/shared/schemas";
import { createSession, setSessionCookie, toAuthUser, verifyPassword } from "@/server/auth";
import { ensureDbReady, prisma } from "@/server/db";
import { clientIp, handler, HttpError, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { ensureLoungeMembership, ensureSavedRoom } from "@/server/rooms";

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest) => {
  await ensureDbReady();
  const ip = clientIp(request);
  enforceRateLimit(`login-ip:${ip}`, 20, 15 * 60_000);

  const input = loginSchema.parse(await readJson(request));
  const normalized = input.username.trim().toLowerCase().replace(/^@+/, "");
  enforceRateLimit(`login-user:${normalized}`, 10, 15 * 60_000);

  const user = await prisma.user.findUnique({ where: { username: normalized } });
  const valid = user ? await verifyPassword(input.password, user.passwordHash) : false;

  if (!user || !valid) {
    throw new HttpError(401, "Invalid username or password");
  }

  await Promise.all([
    prisma.user.update({ where: { id: user.id }, data: { lastSeenAt: new Date() } }),
    ensureSavedRoom(user.id),
    ensureLoungeMembership(user.id),
  ]);

  const { rawToken, expiresAt } = await createSession(user.id, request);
  const response = json({ user: toAuthUser(user) });
  setSessionCookie(response, rawToken, expiresAt, request);
  return response;
});
