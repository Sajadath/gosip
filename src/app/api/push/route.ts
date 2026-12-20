import { requireAuth } from "@/server/auth";
import { handler, json, readJson, HttpError } from "@/server/http";
import { prisma } from "@/server/db";
import { keys, validEndpoint } from "@/server/push";
import { z } from "zod";
export const GET = handler(async (req: Request) => {
  const { session } = await requireAuth(req);
  const device = await prisma.pushDevice.findFirst({ where: { sessionId: session.id } });
  return json({ enabled: !!device, publicKey: (await keys()).publicKey });
});
export const DELETE = handler(async (req: Request) => {
  const { session } = await requireAuth(req);
  await prisma.pushDevice.deleteMany({ where: { sessionId: session.id } });
  return json({ ok: true });
});
export const POST = handler(async (req: Request) => {
  const { session, user } = await requireAuth(req);
  const token = z.string().regex(/^[a-zA-Z0-9_-]+$/);
  const { endpoint, keys } = z
    .object({
      endpoint: z.string().max(2048).refine(validEndpoint),
      keys: z.object({ auth: token.length(22), p256dh: token.length(87) }),
    })
    .parse(await readJson(req));
  if ((await prisma.pushDevice.count({ where: { userId: user.id } })) >= 20)
    throw new HttpError(409, "Too many devices");
  const data = { sessionId: session.id, userId: user.id, keys: JSON.stringify(keys) };
  await prisma.$transaction([
    prisma.pushDevice.deleteMany({ where: { sessionId: session.id } }),
    prisma.pushDevice.upsert({ where: { endpoint }, create: { endpoint, ...data }, update: data }),
  ]);
  return json({ ok: true });
});
