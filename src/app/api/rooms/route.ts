import type { NextRequest } from "next/server";
import { createRoomSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { handler, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { createGroup, listUserRooms } from "@/server/rooms";

export const dynamic = "force-dynamic";

export const GET = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  const rooms = await listUserRooms(user.id);
  return json({ rooms });
});

export const POST = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  enforceRateLimit(`create-room:${user.id}`, 10, 60_000);
  const input = createRoomSchema.parse(await readJson(request));
  const room = await createGroup({
    title: input.title,
    description: input.description,
    password: input.password,
    allowMemberAdd: input.allowMemberAdd,
    memberUsernames: input.memberUsernames,
    creator: user,
  });
  return json({ room }, { status: 201 });
});
