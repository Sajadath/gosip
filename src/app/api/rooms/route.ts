import type { NextRequest } from "next/server";
import { createRoomSchema } from "@/shared/schemas";
import { clientIp, handler, json, readJson } from "@/server/http";
import { getMembers } from "@/server/members";
import { enforceRateLimit } from "@/server/rate-limit";
import { createRoom } from "@/server/rooms";

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest) => {
  enforceRateLimit(`create-room:${clientIp(request)}`, 6, 60_000);
  const { title, clientId, name } = createRoomSchema.parse(await readJson(request));
  const room = await createRoom({ title, creator: { id: clientId, name } });
  await getMembers(room.id).touch(clientId, name);
  return json({ room }, { status: 201 });
});
