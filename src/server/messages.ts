import type { Prisma, User } from "@prisma/client";
import { promises as fs } from "node:fs";
import path from "node:path";
import {
  LIMITS,
  type AttachmentKind,
  type MemberRole,
  type Message,
  type MessagePage,
  type Reaction,
  type Room,
  type RoomInfo,
} from "@/shared/chat";
import { fileKind } from "@/shared/files";
import { createId } from "@/shared/id";
import { avatarUrl, fileUrl, roomPaths } from "./config";
import { ensureDbReady, prisma, reclaimDbSpace } from "./db";
import { HttpError } from "./http";
import { getHub, publishToUser } from "./realtime";
import {notifyRoom} from "./push"
import { buildRoomInfo, getOrCreateDm, requireRoomAccess, toLastPreview } from "./rooms";
import { deleteUploadFile } from "./storage-cleanup";

export const MESSAGE_INCLUDE = {
  sender: {
    select: { id: true, username: true, displayName: true, avatarPath: true },
  },
  reactions: {
    orderBy: { createdAt: "asc" as const },
    include: {
      user: { select: { id: true, displayName: true, avatarPath: true } },
    },
  },
} satisfies Prisma.MessageInclude;

type MessageWithRelations = Prisma.MessageGetPayload<{ include: typeof MESSAGE_INCLUDE }>;

function parseWaveform(raw: string | null): number[] | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export function groupReactions(rows: MessageWithRelations["reactions"]): Reaction[] {
  const byEmoji = new Map<string, Reaction["users"]>();
  for (const row of rows) {
    const list = byEmoji.get(row.emoji) ?? [];
    list.push({
      id: row.user.id,
      name: row.user.displayName,
      avatarUrl: avatarUrl(row.user.avatarPath),
    });
    byEmoji.set(row.emoji, list);
  }
  return [...byEmoji.entries()].map(([emoji, users]) => ({ emoji, users }));
}

export function toMessage(row: MessageWithRelations, room: Room): Message {
  const reactions = groupReactions(row.reactions);

  const isStreamCard = row.attachmentKind === "stream" && !!row.attachmentOriginalName;

  return {
    id: row.id,
    text: row.text,
    sender: {
      id: row.sender?.id ?? row.senderId ?? undefined,
      username: row.sender?.username,
      name: row.sender?.displayName || row.senderName || "Deleted Account",
      avatarUrl: row.sender ? avatarUrl(row.sender.avatarPath) : null,
    },
    createdAt: row.createdAt.toISOString(),
    editedAt: row.editedAt ? row.editedAt.toISOString() : null,
    stream: isStreamCard
      ? {
          id: row.attachmentOriginalName!,
          title: row.text || "Screen share",
          hasAudio: row.attachmentVoice,
          endedAt: row.attachmentMime ?? null,
          duration: row.attachmentDuration ?? null,
        }
      : undefined,
    attachment:
      !isStreamCard && row.attachmentDiskName
        ? {
            url: fileUrl(room, row.attachmentDiskName),
            fileName: row.attachmentOriginalName || row.attachmentDiskName,
            kind:
              (row.attachmentKind as AttachmentKind | null) ??
              (row.attachmentVoice
                ? "audio"
                : fileKind(row.attachmentOriginalName || row.attachmentDiskName, row.attachmentMime ?? undefined)),
            size: row.attachmentSize ?? undefined,
            mime: row.attachmentMime ?? undefined,
            width: row.attachmentWidth ?? undefined,
            height: row.attachmentHeight ?? undefined,
            duration: row.attachmentDuration ?? undefined,
            placeholder: row.attachmentPlaceholder ?? undefined,
            voice: row.attachmentVoice || undefined,
            waveform: parseWaveform(row.attachmentWaveform),
          }
        : undefined,
    replyTo: row.replyToId
      ? {
          id: row.replyToId,
          name: row.replyToName || "Deleted Account",
          text: row.replyToText || undefined,
          attachment: row.replyToAttachmentDiskName
            ? {
                kind:
                  (row.replyToAttachmentKind as AttachmentKind | null) ??
                  (row.replyToAttachmentVoice ? "audio" : fileKind(row.replyToAttachmentFileName || row.replyToAttachmentDiskName)),
                url: fileUrl(room, row.replyToAttachmentDiskName),
                fileName: row.replyToAttachmentFileName || row.replyToAttachmentDiskName,
                voice: row.replyToAttachmentVoice || undefined,
              }
            : undefined,
        }
      : undefined,
    forwardedFrom: row.forwardedFromName
      ? {
          id: row.forwardedFromId ?? undefined,
          name: row.forwardedFromName,
        }
      : undefined,
    reactions: reactions.length > 0 ? reactions : undefined,
  };
}

const CURSOR_SEP = "|";

function encodeCursor(row: { createdAt: Date; id: string }) {
  return `${row.createdAt.toISOString()}${CURSOR_SEP}${row.id}`;
}

export async function listMessages(
  room: Room,
  { cursor, limit, afterDate }: { cursor?: string; limit: number; afterDate?: Date | null },
): Promise<MessagePage> {
  await ensureDbReady();

  const conditions: Prisma.MessageWhereInput[] = [{ roomId: room }];
  if (afterDate) {
    conditions.push({ createdAt: { gt: afterDate } });
  }
  if (cursor) {
    const sep = cursor.lastIndexOf(CURSOR_SEP);
    const cursorIso = sep === -1 ? "" : cursor.slice(0, sep);
    const cursorId = sep === -1 ? cursor : cursor.slice(sep + 1);
    const cursorDate = cursorIso && !Number.isNaN(Date.parse(cursorIso)) ? new Date(cursorIso) : null;

    if (cursorDate) {
      conditions.push({
        OR: [
          { createdAt: { lt: cursorDate } },
          { AND: [{ createdAt: cursorDate }, { id: { lt: cursorId } }] },
        ],
      });
    }
  }
  const where: Prisma.MessageWhereInput = conditions.length === 1 ? conditions[0] : { AND: conditions };

  const rows = await prisma.message.findMany({
    where,
    include: MESSAGE_INCLUDE,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });

  const hasMore = rows.length > limit;
  const pageDesc = hasMore ? rows.slice(0, limit) : rows;
  const pageAsc = pageDesc.reverse();

  return {
    messages: pageAsc.map((row) => toMessage(row, room)),
    nextCursor: hasMore && pageAsc.length > 0 ? encodeCursor(pageAsc[0]) : null,
  };
}

async function resolveReplySnapshot(room: Room, replyToId?: string) {
  if (!replyToId) return {};
  const target = await prisma.message.findFirst({
    where: { id: replyToId, roomId: room },
    include: { sender: { select: { displayName: true } } },
  });
  if (!target) return {};
  return {
    replyToId: target.id,
    replyToName: target.sender?.displayName || target.senderName,
    replyToText: target.text ? target.text.slice(0, LIMITS.replySnippetLength) : null,
    replyToAttachmentKind: target.attachmentKind,
    replyToAttachmentDiskName: target.attachmentDiskName,
    replyToAttachmentFileName: target.attachmentOriginalName ?? target.attachmentDiskName,
    replyToAttachmentVoice: target.attachmentVoice,
  };
}

export interface CreateAttachmentData {
  diskName: string;
  originalName: string;
  kind: AttachmentKind;
  size: number;
  mime?: string;
  width?: number;
  height?: number;
  duration?: number;
  placeholder?: string;
  voice?: boolean;
  waveform?: number[];
}

export async function createMessage(
  room: Room,
  user: User,
  input: {
    id?: string;
    text: string;
    replyToId?: string;
    attachment?: CreateAttachmentData;
    forwardedFrom?: { id?: string | null; name: string };
  },
): Promise<{ message: Message; created: boolean }> {
  await ensureDbReady();
  const id = input.id ?? createId();

  const existing = await prisma.message.findUnique({ where: { id }, include: MESSAGE_INCLUDE });
  if (existing && existing.roomId === room) {
    return { message: toMessage(existing, room), created: false };
  }

  const reply = await resolveReplySnapshot(room, input.replyToId);
  const att = input.attachment;

  const created = await prisma.message.create({
    data: {
      id,
      roomId: room,
      senderId: user.id,
      senderName: user.displayName,
      text: input.text,
      ...reply,
      ...(input.forwardedFrom
        ? {
            forwardedFromId: input.forwardedFrom.id ?? null,
            forwardedFromName: input.forwardedFrom.name.slice(0, LIMITS.maxNameLength),
          }
        : {}),
      ...(att
        ? {
            attachmentDiskName: att.diskName,
            attachmentOriginalName: att.originalName,
            attachmentKind: att.kind,
            attachmentSize: Math.round(att.size),
            attachmentMime: att.mime ?? null,
            attachmentWidth: att.width != null ? Math.round(att.width) : null,
            attachmentHeight: att.height != null ? Math.round(att.height) : null,
            attachmentDuration: att.duration ?? null,
            attachmentPlaceholder: att.placeholder ?? null,
            attachmentVoice: Boolean(att.voice),
            attachmentWaveform: att.waveform ? JSON.stringify(att.waveform) : null,
          }
        : {}),
    },
    include: MESSAGE_INCLUDE,
  });

  await Promise.all([
    prisma.room.update({ where: { id: room }, data: { updatedAt: new Date() } }).catch(() => undefined),
    prisma.roomMember
      .updateMany({ where: { roomId: room, userId: user.id }, data: { lastReadAt: created.createdAt, hidden: false } })
      .catch(() => undefined),
    // Unhide any DM member who previously deleted the chat "for me" so they receive the new message live!
    prisma.roomMember
      .updateMany({ where: { roomId: room, hidden: true }, data: { hidden: false } })
      .catch(() => undefined),
  ]);

  const message = toMessage(created, room);
  getHub(room).publish({ type: "message.created", message });
  void notifyRoom(room,user.id).catch(()=>console.warn("Push delivery unavailable"))

  // Broadcast live inbox update to ALL members of this room across all open tabs (enables instant live PMs & notifications!)
  void (async () => {
    try {
      const [roomRow, members] = await Promise.all([
        prisma.room.findUnique({ where: { id: room } }),
        prisma.roomMember.findMany({ where: { roomId: room }, select: { userId: true } }),
      ]);
      if (!roomRow) return;
      await Promise.all(
        members.map(async ({ userId }) => {
          const info = await buildRoomInfo(roomRow, userId);
          publishToUser(userId, {
            type: "inbox.message.created",
            roomId: room,
            room: info,
            message,
          });
        }),
      );
    } catch {
      // Non-fatal inbox fan-out error
    }
  })();

  return { message, created: true };
}

export async function editMessage(room: Room, messageId: string, user: User, newText: string): Promise<Message> {
  await ensureDbReady();
  const existing = await prisma.message.findFirst({ where: { id: messageId, roomId: room } });
  if (!existing) throw new HttpError(404, "Message not found");
  if (existing.senderId !== user.id) {
    throw new HttpError(403, "You can only edit your own messages");
  }

  const updated = await prisma.message.update({
    where: { id: existing.id },
    data: { text: newText.trim(), editedAt: new Date() },
    include: MESSAGE_INCLUDE,
  });

  const message = toMessage(updated, room);
  getHub(room).publish({ type: "message.updated", message });

  void (async () => {
    try {
      const [roomRow, members] = await Promise.all([
        prisma.room.findUnique({ where: { id: room } }),
        prisma.roomMember.findMany({ where: { roomId: room }, select: { userId: true } }),
      ]);
      if (!roomRow) return;
      await Promise.all(
        members.map(async ({ userId }) => {
          const info = await buildRoomInfo(roomRow, userId);
          publishToUser(userId, {
            type: "inbox.message.updated",
            roomId: room,
            room: info,
            message,
          });
        }),
      );
    } catch {
      // ignore
    }
  })();

  return message;
}

export async function deleteMessage(room: Room, messageId: string, user: User, role: MemberRole): Promise<void> {
  await ensureDbReady();
  const existing = await prisma.message.findFirst({ where: { id: messageId, roomId: room } });
  if (!existing) throw new HttpError(404, "Message not found");

  const canDelete =
    existing.senderId === user.id ||
    role === "owner" ||
    role === "admin";
  if (!canDelete) {
    throw new HttpError(403, "You don't have permission to delete this message");
  }

  await prisma.message.delete({ where: { id: existing.id } });

  // Clear pin pointer if this message was pinned in the room.
  const roomRecord = await prisma.room.findUnique({ where: { id: room } });
  if (roomRecord && roomRecord.pinnedMessageId === existing.id) {
    const updatedRoom = await prisma.room.update({
      where: { id: room },
      data: { pinnedMessageId: null },
    });
    const info = await buildRoomInfo(updatedRoom, user.id);
    getHub(room).publish({ type: "room.updated", room: info });
  }

  // Immediately delete uploaded file on disk and reclaim SQLite space!
  if (existing.attachmentDiskName) {
    await deleteUploadFile(room, existing.attachmentDiskName);
  }
  await reclaimDbSpace(false);

  getHub(room).publish({ type: "message.deleted", id: existing.id });

  void (async () => {
    try {
      const [members, latest] = await Promise.all([
        prisma.roomMember.findMany({ where: { roomId: room }, select: { userId: true } }),
        prisma.message.findFirst({
          where: { roomId: room },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: { id: true, senderName: true, text: true, createdAt: true, attachmentKind: true, attachmentVoice: true },
        }),
      ]);
      const lastMessage = toLastPreview(latest);
      for (const { userId } of members) {
        publishToUser(userId, {
          type: "inbox.message.deleted",
          roomId: room,
          messageId: existing.id,
          lastMessage,
        });
      }
    } catch {
      // ignore
    }
  })();
}

export async function toggleReaction(room: Room, messageId: string, user: User, emoji: string): Promise<Reaction[]> {
  await ensureDbReady();
  const msg = await prisma.message.findFirst({
    where: { id: messageId, roomId: room },
    select: { id: true },
  });
  if (!msg) throw new HttpError(404, "Message not found");

  const existing = await prisma.messageReaction.findUnique({
    where: { messageId_userId_emoji: { messageId: msg.id, userId: user.id, emoji } },
  });

  if (existing) {
    await prisma.messageReaction.delete({ where: { id: existing.id } });
  } else {
    const distinct = await prisma.messageReaction.groupBy({
      by: ["emoji"],
      where: { messageId: msg.id },
    });
    const hasEmoji = distinct.some((d) => d.emoji === emoji);
    if (!hasEmoji && distinct.length >= LIMITS.maxReactionsPerMessage) {
      throw new HttpError(422, "This message has too many different reactions");
    }
    await prisma.messageReaction.create({
      data: { id: createId(16), messageId: msg.id, userId: user.id, emoji },
    });
  }

  const all = await prisma.messageReaction.findMany({
    where: { messageId: msg.id },
    orderBy: { createdAt: "asc" },
    include: { user: { select: { id: true, displayName: true, avatarPath: true } } },
  });

  const reactions = groupReactions(all);
  getHub(room).publish({ type: "message.reactions", id: msg.id, reactions });
  return reactions;
}

/**
 * Forwards a message (text and/or attachment) to one or more destination rooms and/or users (creating DMs on demand).
 * Copies uploaded attachment files onto each destination room's storage so source deletions never break forwarded copies.
 */
export async function forwardMessage(
  sourceRoomId: Room,
  messageId: string,
  user: User,
  input: { targetRoomIds: string[]; targetUserIds: string[]; comment?: string },
): Promise<{ forwardedCount: number; targetRooms: RoomInfo[] }> {
  const sourceAccess = await requireRoomAccess(sourceRoomId, user.id);

  const source = await prisma.message.findFirst({
    where: {
      id: messageId,
      roomId: sourceAccess.room.id,
      ...(sourceAccess.member.clearedAt ? { createdAt: { gt: sourceAccess.member.clearedAt } } : {}),
    },
    include: { sender: { select: { id: true, displayName: true } } },
  });

  if (!source) throw new HttpError(404, "Message not found");
  if (source.attachmentKind === "stream") {
    throw new HttpError(400, "Live stream cards cannot be forwarded");
  }

  // Resolve and deduplicate all target rooms (existing rooms + direct user targets)
  const targetMap = new Map<string, RoomInfo>();

  for (const rawRoomId of input.targetRoomIds) {
    const destAccess = await requireRoomAccess(rawRoomId, user.id);
    targetMap.set(destAccess.room.id, destAccess.info);
  }

  for (const targetUserId of input.targetUserIds) {
    const dmInfo = await getOrCreateDm(user.id, targetUserId);
    targetMap.set(dmInfo.id, dmInfo);
  }

  if (targetMap.size === 0) {
    throw new HttpError(400, "No valid destinations selected");
  }

  const forwardedFrom = {
    id: source.forwardedFromId ?? source.sender?.id ?? source.senderId ?? null,
    name: source.forwardedFromName ?? source.sender?.displayName ?? source.senderName ?? "Unknown",
  };

  const commentText = input.comment?.trim() ?? "";
  const sourceUploadPath = source.attachmentDiskName
    ? path.join(roomPaths(sourceAccess.room.id).uploadsDir, path.basename(source.attachmentDiskName))
    : null;

  let forwardedCount = 0;

  for (const [destRoomId] of targetMap) {
    let attachment: CreateAttachmentData | undefined;

    if (source.attachmentDiskName && sourceUploadPath) {
      const ext = path.extname(source.attachmentDiskName);
      const newDiskName = `${createId(18)}${ext}`;
      const destDir = roomPaths(destRoomId).uploadsDir;
      await fs.mkdir(destDir, { recursive: true });
      const destPath = path.join(destDir, newDiskName);
      try {
        await fs.copyFile(sourceUploadPath, destPath);
        attachment = {
          diskName: newDiskName,
          originalName: source.attachmentOriginalName || newDiskName,
          kind:
            (source.attachmentKind as AttachmentKind | null) ??
            (source.attachmentVoice ? "audio" : fileKind(source.attachmentOriginalName || newDiskName, source.attachmentMime ?? undefined)),
          size: source.attachmentSize ?? 0,
          mime: source.attachmentMime ?? undefined,
          width: source.attachmentWidth ?? undefined,
          height: source.attachmentHeight ?? undefined,
          duration: source.attachmentDuration ?? undefined,
          placeholder: source.attachmentPlaceholder ?? undefined,
          voice: source.attachmentVoice,
          waveform: parseWaveform(source.attachmentWaveform),
        };
      } catch {
        // Source file missing on disk — fall back to forwarding text if present
        if (!source.text) continue;
      }
    }

    await createMessage(destRoomId, user, {
      text: source.text,
      attachment,
      forwardedFrom,
    });

    if (commentText) {
      await createMessage(destRoomId, user, { text: commentText });
    }

    forwardedCount += 1;
  }

  return { forwardedCount, targetRooms: [...targetMap.values()] };
}

/**
 * Forwards multiple selected messages in chronological order to one or more rooms/users.
 */
export async function forwardMessagesBatch(
  sourceRoomId: Room,
  messageIds: string[],
  user: User,
  input: { targetRoomIds: string[]; targetUserIds: string[]; comment?: string },
): Promise<{ forwardedMessages: number; forwardedRooms: number; targetRooms: RoomInfo[] }> {
  const sourceAccess = await requireRoomAccess(sourceRoomId, user.id);
  const uniqueIds = [...new Set(messageIds)];

  const sources = await prisma.message.findMany({
    where: {
      id: { in: uniqueIds },
      roomId: sourceAccess.room.id,
      ...(sourceAccess.member.clearedAt ? { createdAt: { gt: sourceAccess.member.clearedAt } } : {}),
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: { sender: { select: { id: true, displayName: true } } },
  });

  const forwardable = sources.filter((m) => m.attachmentKind !== "stream");
  if (forwardable.length === 0) {
    throw new HttpError(400, "No forwardable messages selected");
  }

  const targetMap = new Map<string, RoomInfo>();
  for (const rawRoomId of input.targetRoomIds) {
    const destAccess = await requireRoomAccess(rawRoomId, user.id);
    targetMap.set(destAccess.room.id, destAccess.info);
  }
  for (const targetUserId of input.targetUserIds) {
    const dmInfo = await getOrCreateDm(user.id, targetUserId);
    targetMap.set(dmInfo.id, dmInfo);
  }
  if (targetMap.size === 0) {
    throw new HttpError(400, "No valid destinations selected");
  }

  const commentText = input.comment?.trim() ?? "";
  let forwardedMessages = 0;

  for (const [destRoomId] of targetMap) {
    for (const source of forwardable) {
      const forwardedFrom = {
        id: source.forwardedFromId ?? source.sender?.id ?? source.senderId ?? null,
        name: source.forwardedFromName ?? source.sender?.displayName ?? source.senderName ?? "Unknown",
      };

      let attachment: CreateAttachmentData | undefined;
      if (source.attachmentDiskName) {
        const sourceUploadPath = path.join(
          roomPaths(sourceAccess.room.id).uploadsDir,
          path.basename(source.attachmentDiskName),
        );
        const ext = path.extname(source.attachmentDiskName);
        const newDiskName = `${createId(18)}${ext}`;
        const destDir = roomPaths(destRoomId).uploadsDir;
        await fs.mkdir(destDir, { recursive: true });
        const destPath = path.join(destDir, newDiskName);
        try {
          await fs.copyFile(sourceUploadPath, destPath);
          attachment = {
            diskName: newDiskName,
            originalName: source.attachmentOriginalName || newDiskName,
            kind:
              (source.attachmentKind as AttachmentKind | null) ??
              (source.attachmentVoice
                ? "audio"
                : fileKind(source.attachmentOriginalName || newDiskName, source.attachmentMime ?? undefined)),
            size: source.attachmentSize ?? 0,
            mime: source.attachmentMime ?? undefined,
            width: source.attachmentWidth ?? undefined,
            height: source.attachmentHeight ?? undefined,
            duration: source.attachmentDuration ?? undefined,
            placeholder: source.attachmentPlaceholder ?? undefined,
            voice: source.attachmentVoice,
            waveform: parseWaveform(source.attachmentWaveform),
          };
        } catch {
          if (!source.text) continue;
        }
      }

      await createMessage(destRoomId, user, {
        text: source.text,
        attachment,
        forwardedFrom,
      });
      forwardedMessages += 1;
    }

    if (commentText) {
      await createMessage(destRoomId, user, { text: commentText });
    }
  }

  return {
    forwardedMessages,
    forwardedRooms: targetMap.size,
    targetRooms: [...targetMap.values()],
  };
}

/**
 * Deletes multiple selected messages that the user has permission to delete,
 * removing attached files on disk and syncing live to all room members.
 */
export async function deleteMessagesBatch(
  room: Room,
  messageIds: string[],
  user: User,
  role: MemberRole,
): Promise<{ deletedIds: string[]; skippedCount: number }> {
  await ensureDbReady();
  const uniqueIds = [...new Set(messageIds)];
  const existing = await prisma.message.findMany({
    where: { id: { in: uniqueIds }, roomId: room },
  });

  const isStaff = role === "owner" || role === "admin";
  const permitted = existing.filter((m) => isStaff || m.senderId === user.id);
  const skippedCount = uniqueIds.length - permitted.length;

  if (permitted.length === 0) {
    throw new HttpError(403, "You don't have permission to delete the selected messages");
  }

  const deletedIds = permitted.map((m) => m.id);
  await prisma.message.deleteMany({ where: { id: { in: deletedIds }, roomId: room } });

  const roomRecord = await prisma.room.findUnique({ where: { id: room } });
  if (roomRecord?.pinnedMessageId && deletedIds.includes(roomRecord.pinnedMessageId)) {
    const updatedRoom = await prisma.room.update({
      where: { id: room },
      data: { pinnedMessageId: null },
    });
    const info = await buildRoomInfo(updatedRoom, user.id);
    getHub(room).publish({ type: "room.updated", room: info });
  }

  await Promise.all(
    permitted
      .filter((m) => m.attachmentDiskName)
      .map((m) => deleteUploadFile(room, m.attachmentDiskName!)),
  );
  await reclaimDbSpace(false);

  const hub = getHub(room);
  for (const id of deletedIds) {
    hub.publish({ type: "message.deleted", id });
  }

  void (async () => {
    try {
      const [members, latest] = await Promise.all([
        prisma.roomMember.findMany({ where: { roomId: room }, select: { userId: true } }),
        prisma.message.findFirst({
          where: { roomId: room },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: { id: true, senderName: true, text: true, createdAt: true, attachmentKind: true, attachmentVoice: true },
        }),
      ]);
      const lastMessage = toLastPreview(latest);
      for (const { userId } of members) {
        for (const id of deletedIds) {
          publishToUser(userId, {
            type: "inbox.message.deleted",
            roomId: room,
            messageId: id,
            lastMessage,
          });
        }
      }
    } catch {
      // ignore
    }
  })();

  return { deletedIds, skippedCount };
}
