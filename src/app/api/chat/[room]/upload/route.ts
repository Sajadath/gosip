import type { NextRequest } from "next/server";
import { LIMITS } from "@/shared/chat";
import { fileKind } from "@/shared/files";
import { createId } from "@/shared/id";
import { uploadFieldsSchema } from "@/shared/schemas";
import { fileUrl, roomPaths } from "@/server/config";
import { clientIp, handler, json, resolveRoom } from "@/server/http";
import { probeMedia } from "@/server/media";
import { buildReplySnapshot, toMessage } from "@/server/messages";
import { enforceRateLimit } from "@/server/rate-limit";
import { getHub } from "@/server/realtime";
import { getRepository } from "@/server/storage";
import { receiveUpload } from "@/server/uploads";

type Context = { params: Promise<{ room: string }> };

export const dynamic = "force-dynamic";

const clientDuration = (seconds?: number) => (seconds ? Math.round(seconds * 10) / 10 : undefined);

export const POST = handler(async (request: NextRequest, { params }: Context) => {
  const room = await resolveRoom(params);
  enforceRateLimit(`upload:${clientIp(request)}`, 20, 60_000);

  const { fields, file } = await receiveUpload(request, roomPaths(room).uploadsDir);
  const input = uploadFieldsSchema.parse(fields);
  const voice = input.voice && file.mime.startsWith("audio/");
  const kind = voice ? "audio" : fileKind(file.originalName, file.mime);
  const media = await probeMedia(file.filePath, kind);

  const { message: stored, created } = await getRepository(room).create({
    id: input.id ?? createId(),
    value: input.text.trim().slice(0, LIMITS.maxTextLength),
    name: input.name,
    senderId: input.senderId,
    date: new Date().toISOString(),
    downloadAbleContent: {
      link: fileUrl(room, file.diskName),
      filename: file.diskName,
      originalName: file.originalName,
      fileSize: file.size,
      mime: file.mime !== "application/octet-stream" ? file.mime : undefined,
      ...media,
      // MediaRecorder output often has no duration header; the recorder's own clock is reliable.
      duration:
        (voice ? clientDuration(input.duration) : undefined) ?? media.duration ?? clientDuration(input.duration),
      ...(voice ? { voice: true, waveform: input.waveform } : {}),
    },
    replyTo: await buildReplySnapshot(room, input.replyToId),
  });

  const message = toMessage(stored, room);
  if (created) getHub(room).publish({ type: "message.created", message });
  return json({ message }, { status: 201 });
});
