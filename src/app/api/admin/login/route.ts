import type { NextRequest } from "next/server";
import { z } from "zod";
import {
  assertSameOrigin,
  createEnvAdminCookieValue,
  setAdminSessionCookie,
  verifyEnvAdminCredentials,
} from "@/server/auth";
import { clientIp, handler, HttpError, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";

export const dynamic = "force-dynamic";

const adminLoginSchema = z.object({
  username: z.string().trim().min(1, "Username is required").max(128),
  password: z.string().min(1, "Password is required").max(256),
});

export const POST = handler(async (request: NextRequest) => {
  assertSameOrigin(request);
  enforceRateLimit(`admin-login:${clientIp(request)}`, 15, 15 * 60_000);

  const input = adminLoginSchema.parse(await readJson(request));
  const verified = verifyEnvAdminCredentials(input.username, input.password);
  if (!verified) {
    throw new HttpError(401, "Invalid admin username or password");
  }

  const { value, expiresAt } = createEnvAdminCookieValue();
  const response = json({ ok: true, username: verified.username });
  setAdminSessionCookie(response, value, expiresAt, request);
  return response;
});
