import type { NextRequest } from "next/server";
import { kickMemberSchema, updateMemberRoleSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { handler, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { getHub } from "@/server/realtime";
import { listBannedMembers, removeMemberFromGroup, updateMemberPermissions } from "@/server/rooms";

type Context = { params: Promise<{ room: string; userId: string }> };

export const dynamic = "force-dynamic";

export const PATCH = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId, userId } = await params;
  enforceRateLimit(`role:${user.id}`, 20, 60_000);

  const patch = updateMemberRoleSchema.parse(await readJson(request));
  await updateMemberPermissions(roomId, user.id, userId, patch);
  const members = await getHub(roomId).members();
  return json({ members });
});

export const DELETE = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId, userId } = await params;
  enforceRateLimit(`kick:${user.id}`, 20, 60_000);

  const body = await request.json().catch(() => ({}));
  const { ban, reason } = kickMemberSchema.parse(body);
  await removeMemberFromGroup(roomId, user.id, userId, { ban, reason });

  const [members, banned] = await Promise.all([
    getHub(roomId).members(),
    listBannedMembers(roomId, user.id),
  ]);
  return json({ members, banned });
});
