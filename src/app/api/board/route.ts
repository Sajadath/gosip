import { requireAuth } from "@/server/auth";
import { handler, json, readJson, HttpError } from "@/server/http";
import { requireRoomAccess } from "@/server/rooms";
import { prisma } from "@/server/db";
import { enforceRateLimit } from "@/server/rate-limit";
import { z } from "zod";
const stroke = z.object({
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  width: z.number().min(1).max(64),
  points: z
    .array(z.tuple([z.number().min(0).max(1200), z.number().min(0).max(800)]))
    .min(1)
    .max(5000),
});
async function access(req: Request) {
  const { user } = await requireAuth(req);
  const params = new URL(req.url).searchParams;
  const { room, member } = await requireRoomAccess(params.get("room") || "", user.id);
  return { userId: user.id, roomId: room.id, member, params };
}
export const GET = handler(async (req: Request) => {
  const { roomId, params } = await access(req);
  const after = z.coerce.number().int().nonnegative().parse(params.get("after"));
  return json(
    await prisma.boardEvent.findMany({ where: { roomId, id: { gt: after } }, orderBy: { id: "asc" }, take: 50 }),
  );
});
export const POST = handler(async (req: Request) => {
  const { userId, roomId, member } = await access(req);
  enforceRateLimit("board:" + userId, 180, 60000);
  const data = z
    .union([
      stroke,
      z.object({
        image: z
          .string()
          .max(600000)
          .regex(/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/),
      }),
      z.object({ clear: z.literal(true) }),
    ])
    .parse(await readJson(req));
  if ("clear" in data && member.role === "member") throw new HttpError(403, "Only moderators can clear the board");
  const create = prisma.boardEvent.create({ data: { userId, roomId, payload: JSON.stringify(data) } });
  if ("clear" in data) await prisma.$transaction([prisma.boardEvent.deleteMany({ where: { roomId } }), create]);
  else await create;
  return json({ ok: true });
});
