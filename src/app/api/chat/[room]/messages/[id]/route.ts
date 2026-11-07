import { promises as fs } from "node:fs";
import path from "node:path";
import type { NextRequest } from "next/server";
import { idSchema } from "@/shared/schemas";
import { roomPaths } from "@/server/config";
import { HttpError, clientIp, handler, json, resolveRoom } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { getHub } from "@/server/realtime";
import { getRepository } from "@/server/storage";

type Context = { params: Promise<{ room: string; id: string }> };

export const DELETE = handler(async (request: NextRequest, { params }: Context) => {
  const room = await resolveRoom(params);
  const id = idSchema.parse((await params).id);
  enforceRateLimit(`delete:${clientIp(request)}`, 30, 10_000);

  const removed = await getRepository(room).remove(id);
  if (!removed) throw new HttpError(404, "Message not found");

  const fileName = removed.downloadAbleContent?.filename;
  if (fileName) {
    const filePath = path.join(roomPaths(room).uploadsDir, path.basename(fileName));
    await fs.rm(filePath, { force: true }).catch((error) => {
      console.error("[api] failed to delete upload", error);
    });
  }

  getHub(room).publish({ type: "message.deleted", id });
  return json({ ok: true });
});
