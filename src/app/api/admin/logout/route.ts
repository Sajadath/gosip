import type { NextRequest } from "next/server";
import { assertSameOrigin, clearAdminSessionCookie } from "@/server/auth";
import { handler, json } from "@/server/http";

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest) => {
  assertSameOrigin(request);
  const response = json({ ok: true });
  clearAdminSessionCookie(response, request);
  return response;
});
