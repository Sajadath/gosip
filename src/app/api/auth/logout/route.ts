import type { NextRequest } from "next/server";
import { clearSessionCookie, getSession } from "@/server/auth";
import { prisma } from "@/server/db";
import { handler, json } from "@/server/http";

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest) => {
  const ctx = await getSession(request);
  if (ctx) {
    await prisma.session.delete({ where: { id: ctx.session.id } }).catch(() => undefined);
  }
  const response = json({ ok: true });
  clearSessionCookie(response, request);
  return response;
});
