import type { NextRequest } from "next/server";
import { requireAuth } from "@/server/auth";
import { handler, json } from "@/server/http";
import { ensureSavedRoom } from "@/server/rooms";

export const dynamic = "force-dynamic";

export const GET = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  const room = await ensureSavedRoom(user.id);
  return json({ room });
});
