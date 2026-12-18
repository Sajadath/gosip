import type { NextRequest } from "next/server";
import { updateChatBackgroundSchema } from "@/shared/schemas";
import { requireAuth, toAuthUser } from "@/server/auth";
import { deleteBackgroundFile, receiveAndSaveBackground } from "@/server/backgrounds";
import { prisma } from "@/server/db";
import { handler, json, readJson } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";

export const dynamic = "force-dynamic";

export const POST = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  enforceRateLimit(`bg-upload:${user.id}`, 10, 60_000);

  const fileName = await receiveAndSaveBackground(request);
  const oldPath = user.chatBgPath;

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      chatBgPath: fileName,
      chatBgPreset: "custom",
    },
  });

  if (oldPath && oldPath !== fileName) {
    await deleteBackgroundFile(oldPath);
  }

  return json({ user: toAuthUser(updated) });
});

export const PATCH = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  enforceRateLimit(`bg-update:${user.id}`, 30, 60_000);

  const input = updateChatBackgroundSchema.parse(await readJson(request));
  const oldPath = user.chatBgPath;

  const nextPreset =
    input.clearCustomImage && (input.preset ?? user.chatBgPreset) === "custom"
      ? "default"
      : input.preset;

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(nextPreset !== undefined ? { chatBgPreset: nextPreset } : {}),
      ...(input.blur !== undefined ? { chatBgBlur: input.blur } : {}),
      ...(input.dim !== undefined ? { chatBgDim: input.dim } : {}),
      ...(input.clearCustomImage ? { chatBgPath: null } : {}),
    },
  });

  if (input.clearCustomImage && oldPath) {
    await deleteBackgroundFile(oldPath);
  }

  return json({ user: toAuthUser(updated) });
});

export const DELETE = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  const oldPath = user.chatBgPath;

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      chatBgPreset: "default",
      chatBgPath: null,
      chatBgBlur: 0,
      chatBgDim: 25,
    },
  });

  if (oldPath) {
    await deleteBackgroundFile(oldPath);
  }

  return json({ user: toAuthUser(updated) });
});
