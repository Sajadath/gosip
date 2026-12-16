import type { NextRequest } from "next/server";
import { requireAuth, toPublicUser } from "@/server/auth";
import { prisma } from "@/server/db";
import { handler, json } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { isUserOnline } from "@/server/realtime";

export const dynamic = "force-dynamic";

export const GET = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  enforceRateLimit(`user-search:${user.id}`, 40, 10_000);

  const raw = (request.nextUrl.searchParams.get("q") ?? "").trim().replace(/^@+/, "");
  const query = raw.toLowerCase();

  const users = await prisma.user.findMany({
    where: query
      ? {
          OR: [
            { username: { contains: query } },
            { displayName: { contains: raw } },
          ],
        }
      : { id: { not: user.id } },
    orderBy: [{ lastSeenAt: "desc" }],
    take: 20,
  });

  return json({
    users: users.map((u) => toPublicUser(u, isUserOnline(u.id))),
  });
});
