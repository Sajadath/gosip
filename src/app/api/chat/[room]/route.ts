import type { NextRequest } from "next/server";
import { HttpError, clientIp, handler, json } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { getRoomInfo } from "@/server/rooms";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

/** Room lookup, used to validate a code before navigating to it. */
export const GET = handler(async (request: NextRequest, { params }: Context) => {
  // Lookups are cheap, but throttle them so codes can't be brute-forced.
  enforceRateLimit(`room-lookup:${clientIp(request)}`, 30, 60_000);
  const { room } = await params;
  const info = await getRoomInfo(room);
  if (!info) throw new HttpError(404, "No room with that code");
  return json({ room: info });
});
