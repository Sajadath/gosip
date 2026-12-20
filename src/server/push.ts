import * as webpush from "web-push";
import { prisma } from "./db";
import { roomHref } from "@/shared/chat";

export async function keys() {
  const key = "vapid";
  const saved = await prisma.instanceSetting.findUnique({ where: { key } });
  const item =
    saved ??
    (await prisma.instanceSetting.upsert({
      where: { key },
      create: { key, value: JSON.stringify(webpush.generateVAPIDKeys()) },
      update: {},
    }));
  return JSON.parse(item.value) as { privateKey: string; publicKey: string };
}
export function validEndpoint(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(
        url.hostname,
      )
    );
  } catch {
    return false;
  }
}
export async function notifyRoom(roomId: string, senderId: string) {
  const now = new Date();
  const devices = await prisma.pushDevice.findMany({
    where: {
      userId: {
        not: senderId,
        in: (
          await prisma.roomMember.findMany({
            where: { roomId, hidden: false, OR: [{ mutedUntil: null }, { mutedUntil: { lte: now } }] },
            select: { userId: true },
          })
        ).map((m) => m.userId),
      },
    },
  });
  if (!devices.length) return;
  const sessions = await prisma.session.findMany({
    where: { id: { in: devices.map((d) => d.sessionId) }, expiresAt: { gt: now }, user: { status: "active" } },
    select: { id: true, userId: true },
  });
  const active = new Map(sessions.map((s) => [s.id, s.userId]));
  const vapidDetails = {
    subject: process.env.GOSIP_PUSH_CONTACT || "mailto:admin@example.com",
    ...(await keys()),
  };
  const payload = JSON.stringify({ href: roomHref(roomId), roomId });
  for (let i = 0; i < devices.length; i += 8)
    await Promise.all(
      devices.slice(i, i + 8).map(async (d) => {
        const { endpoint, sessionId } = d;
        if (active.get(sessionId) === d.userId && validEndpoint(endpoint)) {
          try {
            await webpush.sendNotification({ endpoint, keys: JSON.parse(d.keys) }, payload, {
              vapidDetails,
              TTL: 3600,
              timeout: 8000,
            });
            return;
          } catch (e) {
            if (![404, 410].includes((e as { statusCode: number }).statusCode)) return;
          }
        }
        await prisma.pushDevice.deleteMany({ where: { endpoint, sessionId } });
      }),
    );
}
