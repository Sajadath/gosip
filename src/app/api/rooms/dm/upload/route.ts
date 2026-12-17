import type { NextRequest } from "next/server";
import { LIMITS } from "@/shared/chat";
import { fileKind } from "@/shared/files";
import { idSchema, uploadFieldsSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { roomPaths } from "@/server/config";
import { prisma } from "@/server/db";
import { handler, HttpError, json } from "@/server/http";
import { probeMedia } from "@/server/media";
import { createMessage } from "@/server/messages";
import { enforceRateLimit } from "@/server/rate-limit";
import { getOrCreateDm } from "@/server/rooms";
import { deleteUploadFile } from "@/server/storage-cleanup";
import { receiveUpload } from "@/server/uploads";

export const dynamic = "force-dynamic";

const clientDuration = (seconds?: number) => (seconds ? Math.round(seconds * 10) / 10 : undefined);

/** Uploads the very first file/voice message in a draft DM, creating the DM room only once the upload starts. */
export const POST = handler(async (request: NextRequest) => {
  const { user } = await requireAuth(request);
  enforceRateLimit(`upload:${user.id}`, 25, 60_000);

  const targetUserId = idSchema.parse(request.nextUrl.searchParams.get("targetUserId") ?? "");
  const target = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!target) throw new HttpError(404, "User not found");

  const room = await getOrCreateDm(user.id, target.id);
  const { fields, file } = await receiveUpload(request, roomPaths(room.id).uploadsDir);

  try {
    const input = uploadFieldsSchema.parse(fields);
    const voice = input.voice && file.mime.startsWith("audio/");
    const kind = voice ? "audio" : fileKind(file.originalName, file.mime);
    const media = await probeMedia(file.filePath, kind);

    const { message } = await createMessage(room.id, user, {
      id: input.id,
      text: input.text.trim().slice(0, LIMITS.maxTextLength),
      replyToId: input.replyToId,
      attachment: {
        diskName: file.diskName,
        originalName: file.originalName,
        kind,
        size: file.size,
        mime: file.mime !== "application/octet-stream" ? file.mime : undefined,
        width: media.width,
        height: media.height,
        placeholder: media.placeholder,
        duration:
          (voice ? clientDuration(input.duration) : undefined) ?? media.duration ?? clientDuration(input.duration),
        ...(voice ? { voice: true, waveform: input.waveform } : {}),
      },
    });

    return json({ room, message }, { status: 201 });
  } catch (error) {
    await deleteUploadFile(room.id, file.diskName);
    throw error;
  }
});
