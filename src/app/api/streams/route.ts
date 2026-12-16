import type { NextRequest } from "next/server";
import { requireAuth } from "@/server/auth";
import { handler, json } from "@/server/http";
import { listUserLiveStreams } from "@/server/streams";

export const dynamic = "force-dynamic";

export const GET = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  const streams = await listUserLiveStreams(user.id);
  return json({ streams });
});
