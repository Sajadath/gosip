import { requireAdmin } from "@/server/auth";
import { ensureDbReady, prisma } from "@/server/db";
import { DATA_DIR } from "@/server/config";
import { handler, json, readJson } from "@/server/http";
import { statfs } from "node:fs/promises";
import { verified } from "@/server/restore";
import { HttpError } from "@/server/http";
import { onlineUserCount } from "@/server/realtime";
import { importLegacyCode } from "@/server/invites";
import { z } from "zod";
import { metrics } from "@/server/metrics";
export const GET = handler(async (req: Request) => {
  await requireAdmin(req);
  await ensureDbReady();
  await importLegacyCode();
  const disk = await statfs(DATA_DIR);
  const setting = await prisma.instanceSetting.findUnique({ where: { key: "registration" } });
  return json({
    registration: setting?.value ?? "open",
    pending: await verified(),
    inviteReady: !!(await prisma.registrationInvite.findFirst({ where: { enabled: true }, select: { id: true } })),
    history: metrics().history,
    cores: metrics().cores,
    online: onlineUserCount(),
    uptime: Math.round(process.uptime()),
    memory: process.memoryUsage().rss,
    free: disk.bavail * disk.bsize,
    total: disk.blocks * disk.bsize,
  });
});
export const POST = handler(async (req: Request) => {
  await requireAdmin(req);
  await ensureDbReady();
  const value = z.enum(["open", "closed", "invite"]).parse(await readJson(req));
  await importLegacyCode();
  if (value === "invite" && !(await prisma.registrationInvite.findFirst({ where: { enabled: true } })))
    throw new HttpError(400, "Add or enable a code first.");
  const key = "registration";
  await prisma.instanceSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
  return json({ ok: true });
});
