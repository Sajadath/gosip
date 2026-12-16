import type { NextRequest } from "next/server";
import { requireAuth, toSessionInfo } from "@/server/auth";
import { prisma } from "@/server/db";
import { handler, json } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = handler(async (request: NextRequest) => {
  const { user, session } = await requireAuth(request);
  const rows = await prisma.session.findMany({
    where: { userId: user.id, expiresAt: { gt: new Date() } },
    orderBy: { lastUsedAt: "desc" },
  });
  return json({ sessions: rows.map((row) => toSessionInfo(row, session.id)) });
});

export const DELETE = handler(async (request: NextRequest) => {
  const { user, session } = await requireAuth(request);
  const id = request.nextUrl.searchParams.get("id");

  if (id) {
    if (id === session.id) {
      return json({ ok: false, error: "Use Log out to end your current session" }, { status: 400 });
    }
    await prisma.session.deleteMany({ where: { id, userId: user.id } });
  } else {
    // Revoke all other sessions
    await prisma.session.deleteMany({ where: { userId: user.id, id: { not: session.id } } });
  }

  const remaining = await prisma.session.findMany({
    where: { userId: user.id, expiresAt: { gt: new Date() } },
    orderBy: { lastUsedAt: "desc" },
  });
  return json({ sessions: remaining.map((row) => toSessionInfo(row, session.id)) });
});
