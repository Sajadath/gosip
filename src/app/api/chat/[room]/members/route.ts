import type { NextRequest } from "next/server";
import { handler, json, resolveRoom } from "@/server/http";
import { getHub } from "@/server/realtime";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

export const GET = handler(async (_request: NextRequest, { params }: Context) => {
  const room = await resolveRoom(params);
  return json({ members: await getHub(room).members() });
});
