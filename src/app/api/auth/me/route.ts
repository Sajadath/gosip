import type { NextRequest } from "next/server";
import { deleteAccountSchema, updateProfileSchema } from "@/shared/schemas";
import { clearSessionCookie, getSession, requireAuth, toAuthUser, verifyPassword } from "@/server/auth";
import { prisma } from "@/server/db";
import { clientIp, handler, HttpError, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { getHub } from "@/server/realtime";
import { permanentlyDeleteUser } from "@/server/users";

export const dynamic = "force-dynamic";

export const GET = handler(async (request: NextRequest) => {
  const ctx = await getSession(request);
  if (!ctx) return json({ user: null });
  return json({ user: toAuthUser(ctx.user) });
});

export const PATCH = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  enforceRateLimit(`profile:${user.id}`, 20, 60_000);

  const input = updateProfileSchema.parse(await readJson(request));
  if (input.username && input.username !== user.username) {
    const taken = await prisma.user.findUnique({ where: { username: input.username }, select: { id: true } });
    if (taken && taken.id !== user.id) {
      throw new HttpError(409, `Username @${input.username} is already taken`);
    }
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
      ...(input.username !== undefined ? { username: input.username } : {}),
      ...(input.bio !== undefined ? { bio: input.bio } : {}),
    },
  });

  // Notify every room this user is in so their display name / avatar updates live.
  const memberships = await prisma.roomMember.findMany({
    where: { userId: user.id },
    select: { roomId: true },
  });
  for (const m of memberships) getHub(m.roomId).announceMembers();

  return json({ user: toAuthUser(updated) });
});

/** Permanently deletes the account, user avatar, Saved Messages files, and reclaims storage. */
export const DELETE = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  enforceRateLimit(`delete-account:${clientIp(request)}`, 5, 15 * 60_000);

  const { password } = deleteAccountSchema.parse(await readJson(request));
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) throw new HttpError(401, "Incorrect password");

  await permanentlyDeleteUser(user.id);

  const response = json({ ok: true });
  clearSessionCookie(response, request);
  return response;
});
