import type { NextRequest } from "next/server";
import { createId } from "@/shared/id";
import { registerSchema } from "@/shared/schemas";
import { createSession, hashPassword, setSessionCookie, toAuthUser } from "@/server/auth";
import { ensureDbReady, prisma } from "@/server/db";
import { clientIp, handler, HttpError, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { ensureLoungeMembership, ensureSavedRoom } from "@/server/rooms";

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest) => {
  await ensureDbReady();
  enforceRateLimit(`register:${clientIp(request)}`, 10, 15 * 60_000);

  const input = registerSchema.parse(await readJson(request));
  const existing = await prisma.user.findUnique({
    where: { username: input.username },
    select: { id: true },
  });
  if (existing) {
    throw new HttpError(409, `Username @${input.username} is already taken`);
  }

  const passwordHash = await hashPassword(input.password);
  const envAdmins = (process.env.GOSIP_ADMIN_USERNAMES ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase().replace(/^@+/, ""))
    .filter(Boolean);
  const shouldBeAdmin = envAdmins.includes(input.username);

  const user = await prisma.user.create({
    data: {
      id: createId(16),
      username: input.username,
      displayName: input.displayName,
      bio: input.bio,
      passwordHash,
      isAdmin: shouldBeAdmin,
    },
  });

  await Promise.all([ensureSavedRoom(user.id), ensureLoungeMembership(user.id)]);
  const { rawToken, expiresAt } = await createSession(user.id, request);

  const response = json({ user: toAuthUser(user) }, { status: 201 });
  setSessionCookie(response, rawToken, expiresAt, request);
  return response;
});
