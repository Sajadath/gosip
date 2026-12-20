import { usernameSchema, nameSchema } from "@/shared/schemas";
import { ensureDbReady, prisma } from "@/server/db";
import { clientIp, handler, HttpError, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { z } from "zod";

const identity = z.object({ username: usernameSchema, displayName: nameSchema });

export const POST = handler(async (request: Request) => {
  enforceRateLimit(`availability:${clientIp(request)}`, 30, 60_000);
  const { username } = identity.parse(await readJson(request));
  await ensureDbReady();
  const policy = await prisma.instanceSetting.findUnique({ where: { key: "registration" } });
  if (policy?.value === "closed") throw new HttpError(403, "Registration is closed. Contact an administrator.");
  const existing = await prisma.user.findUnique({ where: { username }, select: { id: true } });
  if (existing) throw new HttpError(409, `Username @${username} is already taken`);
  return json({ username, inviteRequired: policy?.value === "invite" });
});
