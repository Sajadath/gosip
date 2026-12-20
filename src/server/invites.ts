import { prisma } from "./db";
import { createId } from "@/shared/id";

// Persist the legacy code once, so deleting it in the panel survives restarts.
export async function importLegacyCode() {
  const code = process.env.GOSIP_INVITE_CODE?.trim();
  if (!code) return;
  const key = "legacyRegistrationCodeImported";
  if (await prisma.instanceSetting.findUnique({ where: { key } })) return;
  await prisma.$transaction(async (tx) => {
    if (await tx.instanceSetting.findUnique({ where: { key } })) return;
    await tx.registrationInvite.upsert({
      where: { code },
      create: { code, id: createId(16), username: "server", displayName: "Server configuration" },
      update: {},
    });
    await tx.instanceSetting.create({ data: { key, value: "yes" } });
  });
}
