import type { NextRequest } from "next/server";
import { assertSameOrigin, requireManagedUser } from "@/server/auth";
import { prisma } from "@/server/db";
import { handler, HttpError, json } from "@/server/http";
import { disconnectUserEverywhere } from "@/server/realtime";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const DELETE = handler(async (request: NextRequest, { params }: Context) => {
  assertSameOrigin(request);
  const { id } = await params;
  await requireManagedUser(request,id)

  const target = await prisma.user.findUnique({ where: { id }, select: { id: true } });
  if (!target) throw new HttpError(404, "User not found");

  const sessionId = new URL(request.url).searchParams.get("sessionId");
  if (sessionId) {
    await prisma.session.deleteMany({ where: { id: sessionId, userId: target.id } });
  } else {
    await prisma.session.deleteMany({ where: { userId: target.id } });
    disconnectUserEverywhere(target.id);
  }

  return json({ ok: true });
});
