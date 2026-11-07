import type { NextRequest } from "next/server";
import { typingSchema } from "@/shared/schemas";
import { clientIp, handler, readJson, resolveRoom } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { getHub } from "@/server/realtime";

type Context = { params: Promise<{ room: string }> };

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const room = await resolveRoom(params);
  enforceRateLimit(`typing:${clientIp(request)}`, 20, 10_000);
  const { clientId, name, activity } = typingSchema.parse(await readJson(request));
  getHub(room).publish({ type: "typing", clientId, name, activity }, { exceptClientId: clientId });
  return new Response(null, { status: 204 });
});
