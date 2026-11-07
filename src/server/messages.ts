import path from "node:path";
import { LIMITS, type Message, type Reaction, type Room } from "@/shared/chat";
import { fileKind } from "@/shared/files";
import { fileUrl } from "./config";
import { getRepository, type StoredMessage } from "./storage";

function fileNameFromLink(link: string) {
  try {
    return path.posix.basename(decodeURIComponent(link.split("?")[0]));
  } catch {
    return path.posix.basename(link.split("?")[0]);
  }
}

export function toReactions(stored: StoredMessage["reactions"]): Reaction[] | undefined {
  if (!stored) return undefined;
  const reactions = Object.entries(stored)
    .filter(([, users]) => Array.isArray(users) && users.length > 0)
    .map(([emoji, users]) => ({ emoji, users }));
  return reactions.length > 0 ? reactions : undefined;
}

export function toMessage(stored: StoredMessage, room: Room): Message {
  const file = stored.downloadAbleContent;
  const reply = stored.replyTo;

  return {
    id: stored.id,
    text: typeof stored.value === "string" ? stored.value : JSON.stringify(stored.value ?? ""),
    sender: { name: stored.name?.trim() || "Anonymous", id: stored.senderId },
    createdAt: stored.date,
    attachment: file?.filename
      ? {
          url: fileUrl(room, file.filename),
          fileName: file.originalName || file.filename,
          kind: file.voice ? "audio" : fileKind(file.originalName || file.filename, file.mime),
          size: file.fileSize,
          mime: file.mime,
          width: file.width,
          height: file.height,
          duration: file.duration,
          placeholder: file.placeholder,
          voice: file.voice || undefined,
          waveform: file.waveform,
        }
      : undefined,
    replyTo: reply?.id
      ? {
          id: reply.id,
          name: reply.name || "Anonymous",
          text: reply.chatMessage || undefined,
          attachment: reply.downloadAbleContentLink
            ? (() => {
                const name = fileNameFromLink(reply.downloadAbleContentLink);
                return {
                  kind: reply.voice ? "audio" : fileKind(name),
                  url: fileUrl(room, name),
                  fileName: name,
                  voice: reply.voice || undefined,
                };
              })()
            : undefined,
        }
      : undefined,
    reactions: toReactions(stored.reactions),
  };
}

/** Builds the reply snapshot from the stored target, so clients can't forge quotes. */
export async function buildReplySnapshot(room: Room, replyToId?: string): Promise<StoredMessage["replyTo"]> {
  if (!replyToId) return undefined;
  const target = await getRepository(room).get(replyToId);
  if (!target) return undefined;
  return {
    id: target.id,
    name: target.name,
    chatMessage: target.value ? target.value.slice(0, LIMITS.replySnippetLength) : undefined,
    downloadAbleContentLink: target.downloadAbleContent?.filename
      ? fileUrl(room, target.downloadAbleContent.filename)
      : undefined,
    voice: target.downloadAbleContent?.voice || undefined,
  };
}
