import type { NextRequest } from "next/server";
import { LIMITS } from "@/shared/chat";
import { fileKind } from "@/shared/files";
import { uploadFieldsSchema } from "@/shared/schemas";
import { requireAuth } from "@/server/auth";
import { roomPaths } from "@/server/config";
import { handler, json } from "@/server/http";
import { probeMedia } from "@/server/media";
import { createMessage } from "@/server/messages";
import { enforceRateLimit } from "@/server/rate-limit";
import { requireRoomAccess } from "@/server/rooms";
import { deleteUploadFile } from "@/server/storage-cleanup";
import { receiveUpload } from "@/server/uploads";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

const clientDuration = (seconds?: number) => (seconds ? Math.round(seconds * 10) / 10 : undefined);

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const { user } = await requireAuth(request);
  const { room: roomId } = await params;
  const access = await requireRoomAccess(roomId, user.id);
  enforceRateLimit(`upload:${user.id}`, 25, 60_000);

  const { fields, file } = await receiveUpload(request, roomPaths(access.room.id).uploadsDir);

  try {
    const input = uploadFieldsSchema.parse(fields);
    const voice = input.voice && file.mime.startsWith("audio/");
    const kind = voice ? "audio" : fileKind(file.originalName, file.mime);
    const media = await probeMedia(file.filePath, kind);

    const { message } = await createMessage(access.room.id, user, {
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

    return json({ message }, { status: 201 });
  } catch (error) {
    // Ensure failed validation or DB error never leaks an orphan file on disk.
    await deleteUploadFile(access.room.id, file.diskName);
    throw error;
  }
});
