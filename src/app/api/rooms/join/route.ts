import type { NextRequest } from "next/server";
import { z } from "zod";
import { LIMITS, normalizeRoomCode } from "@/shared/chat";
import { requireAuth } from "@/server/auth";
import { handler, HttpError, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { joinGroupWithPassword } from "@/server/rooms";

export const dynamic = "force-dynamic";

const joinSchema = z.object({
  code: z.string().trim().min(1).max(200),
  password: z.string().max(LIMITS.maxRoomPasswordLength).optional(),
});

export const POST = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  enforceRateLimit(`join-room:${user.id}`, 15, 60_000);

  const { code: raw, password } = joinSchema.parse(await readJson(request));
  const code = normalizeRoomCode(raw);
  if (!code) throw new HttpError(400, "Invalid group invite code");

  const room = await joinGroupWithPassword(code, user.id, password);
  return json({ room });
});
