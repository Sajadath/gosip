import type { User } from "@prisma/client";
import {
  roomHref,
  type LiveStreamInfo,
  type LiveStreamViewer,
  type MemberRole,
  type Message,
  type Room,
  type StreamSignalPayload,
} from "@/shared/chat";
import { createId } from "@/shared/id";
import { avatarUrl } from "./config";
import { ensureDbReady, prisma } from "./db";
import { HttpError } from "./http";
import { toMessage } from "./messages";
import { getHub } from "./realtime";

interface ActiveStreamRecord {
  id: string;
  roomId: Room;
  hostId: string;
  hostPeerId: string;
  hostName: string;
  hostUsername: string;
  hostAvatarUrl: string | null;
  title: string;
  hasAudio: boolean;
  startedAt: Date;
  messageId: string;
  viewers: Map<string, LiveStreamViewer>;
}

const globalStreams = globalThis as unknown as {
  __gosipLiveStreams?: Map<string, ActiveStreamRecord>;
};

const activeStreams = (globalStreams.__gosipLiveStreams ??= new Map<string, ActiveStreamRecord>());
export function clearStreams(){activeStreams.clear()}

function serializeStream(record: ActiveStreamRecord, extra?: { roomTitle?: string; roomHref?: string }): LiveStreamInfo {
  return {
    id: record.id,
    roomId: record.roomId,
    roomTitle: extra?.roomTitle,
    roomHref: extra?.roomHref ?? roomHref(record.roomId),
    hostId: record.hostId,
    hostPeerId: record.hostPeerId,
    hostName: record.hostName,
    hostUsername: record.hostUsername,
    hostAvatarUrl: record.hostAvatarUrl,
    title: record.title,
    hasAudio: record.hasAudio,
    startedAt: record.startedAt.toISOString(),
    messageId: record.messageId,
    viewers: [...record.viewers.values()],
  };
}

export function listRoomStreams(roomId: Room): LiveStreamInfo[] {
  const result: LiveStreamInfo[] = [];
  for (const record of activeStreams.values()) {
    if (record.roomId === roomId) result.push(serializeStream(record));
  }
  return result.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

export async function listUserLiveStreams(userId: string): Promise<LiveStreamInfo[]> {
  await ensureDbReady();
  const memberships = await prisma.roomMember.findMany({
    where: { userId },
    include: { room: { select: { id: true, title: true, kind: true } } },
  });
  const roomMap = new Map(memberships.map((m) => [m.roomId, m.room]));

  const out: LiveStreamInfo[] = [];
  for (const record of activeStreams.values()) {
    const room = roomMap.get(record.roomId);
    if (!room) continue;
    out.push(
      serializeStream(record, {
        roomTitle: room.kind === "dm" ? record.hostName : room.title,
        roomHref: roomHref(room.id),
      }),
    );
  }
  return out.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

function broadcastRoomStreams(roomId: Room) {
  getHub(roomId).publish({ type: "streams", streams: listRoomStreams(roomId) });
}

const STREAM_MSG_INCLUDE = {
  sender: { select: { id: true, username: true, displayName: true, avatarPath: true } },
  reactions: {
    orderBy: { createdAt: "asc" as const },
    include: { user: { select: { id: true, displayName: true, avatarPath: true } } },
  },
};

export async function startRoomStream({
  roomId,
  host,
  hostPeerId,
  title,
  hasAudio,
}: {
  roomId: Room;
  host: User;
  hostPeerId: string;
  title?: string;
  hasAudio: boolean;
}): Promise<{ stream: LiveStreamInfo; message: Message }> {
  await ensureDbReady();
  const hub = getHub(roomId);
  if (!hub.hasPeer(hostPeerId, host.id)) {
    throw new HttpError(409, "Realtime connection is still establishing. Try again in a moment.");
  }

  // Stop any existing stream by this host in this room before starting a new one.
  for (const existing of [...activeStreams.values()]) {
    if (existing.roomId === roomId && existing.hostId === host.id) {
      await finishStreamRecord(existing);
    }
  }

  const streamId = createId(14);
  const messageId = createId();
  const cleanTitle = title?.trim() || `${host.displayName}'s live stream`;
  const startedAt = new Date();

  const createdMsg = await prisma.message.create({
    data: {
      id: messageId,
      roomId,
      senderId: host.id,
      senderName: host.displayName,
      text: cleanTitle,
      createdAt: startedAt,
      attachmentKind: "stream",
      attachmentOriginalName: streamId,
      attachmentVoice: hasAudio,
      attachmentMime: null,
      attachmentDuration: null,
    },
    include: STREAM_MSG_INCLUDE,
  });

  await prisma.room.update({ where: { id: roomId }, data: { updatedAt: startedAt } }).catch(() => undefined);

  const record: ActiveStreamRecord = {
    id: streamId,
    roomId,
    hostId: host.id,
    hostPeerId,
    hostName: host.displayName,
    hostUsername: host.username,
    hostAvatarUrl: avatarUrl(host.avatarPath),
    title: cleanTitle,
    hasAudio,
    startedAt,
    messageId,
    viewers: new Map(),
  };

  activeStreams.set(streamId, record);

  const message = toMessage(createdMsg, roomId);
  hub.publish({ type: "message.created", message });
  broadcastRoomStreams(roomId);

  return { stream: serializeStream(record), message };
}

export async function updateRoomStream(
  roomId: Room,
  streamId: string,
  actorId: string,
  patch: { title?: string; hasAudio?: boolean },
): Promise<LiveStreamInfo> {
  const record = activeStreams.get(streamId);
  if (!record || record.roomId !== roomId) throw new HttpError(404, "Live stream not found");
  if (record.hostId !== actorId) throw new HttpError(403, "Only the streamer can update stream settings");

  if (patch.title !== undefined && patch.title.trim()) record.title = patch.title.trim();
  if (patch.hasAudio !== undefined) record.hasAudio = patch.hasAudio;

  const updated = await prisma.message
    .update({
      where: { id: record.messageId },
      data: { text: record.title, attachmentVoice: record.hasAudio },
      include: STREAM_MSG_INCLUDE,
    })
    .catch(() => null);

  if (updated) {
    getHub(roomId).publish({ type: "message.updated", message: toMessage(updated, roomId) });
  }
  broadcastRoomStreams(roomId);
  return serializeStream(record);
}

async function finishStreamRecord(record: ActiveStreamRecord) {
  if (!activeStreams.delete(record.id)) return;
  const endedAt = new Date();
  const durationSeconds = Math.max(1, Math.round((endedAt.getTime() - record.startedAt.getTime()) / 1000));

  const updated = await prisma.message
    .update({
      where: { id: record.messageId },
      data: {
        attachmentMime: endedAt.toISOString(),
        attachmentDuration: durationSeconds,
      },
      include: STREAM_MSG_INCLUDE,
    })
    .catch(() => null);

  const hub = getHub(record.roomId);
  if (updated) {
    hub.publish({ type: "message.updated", message: toMessage(updated, record.roomId) });
  }
  broadcastRoomStreams(record.roomId);
}

export async function stopRoomStream(roomId: Room, streamId: string, actorId: string, actorRole: MemberRole) {
  const record = activeStreams.get(streamId);
  if (!record || record.roomId !== roomId) return;
  if (record.hostId !== actorId && actorRole !== "owner" && actorRole !== "admin") {
    throw new HttpError(403, "Only the streamer or a group admin can end this stream");
  }
  await finishStreamRecord(record);
}

export function joinRoomStream(roomId: Room, streamId: string, viewer: User, peerId: string): LiveStreamInfo {
  const record = activeStreams.get(streamId);
  if (!record || record.roomId !== roomId) throw new HttpError(404, "This stream has ended");
  const hub = getHub(roomId);
  if (!hub.hasPeer(peerId, viewer.id)) {
    throw new HttpError(409, "Realtime connection not ready");
  }

  if (peerId !== record.hostPeerId) {
    record.viewers.set(peerId, {
      peerId,
      userId: viewer.id,
      username: viewer.username,
      name: viewer.displayName,
      avatarUrl: avatarUrl(viewer.avatarPath),
    });
    hub.sendToPeer(record.hostPeerId, {
      type: "stream.signal",
      streamId: record.id,
      fromPeerId: peerId,
      fromUser: {
        id: viewer.id,
        name: viewer.displayName,
        username: viewer.username,
        avatarUrl: avatarUrl(viewer.avatarPath),
      },
      signal: { kind: "viewer-join" },
    });
    broadcastRoomStreams(roomId);
  }

  return serializeStream(record);
}

export function leaveRoomStream(roomId: Room, streamId: string, viewer: User, peerId: string) {
  const record = activeStreams.get(streamId);
  if (!record || record.roomId !== roomId) return;
  if (record.viewers.delete(peerId)) {
    getHub(roomId).sendToPeer(record.hostPeerId, {
      type: "stream.signal",
      streamId: record.id,
      fromPeerId: peerId,
      fromUser: {
        id: viewer.id,
        name: viewer.displayName,
        username: viewer.username,
        avatarUrl: avatarUrl(viewer.avatarPath),
      },
      signal: { kind: "viewer-leave" },
    });
    broadcastRoomStreams(roomId);
  }
}

export function relayStreamSignal({
  roomId,
  streamId,
  fromPeerId,
  fromUser,
  toPeerId,
  signal,
}: {
  roomId: Room;
  streamId: string;
  fromPeerId: string;
  fromUser: User;
  toPeerId: string;
  signal: StreamSignalPayload;
}) {
  const record = activeStreams.get(streamId);
  if (!record || record.roomId !== roomId) throw new HttpError(404, "Stream is no longer live");

  const hub = getHub(roomId);
  if (!hub.hasPeer(fromPeerId, fromUser.id)) {
    throw new HttpError(403, "Invalid stream peer");
  }

  hub.sendToPeer(toPeerId, {
    type: "stream.signal",
    streamId,
    fromPeerId,
    fromUser: {
      id: fromUser.id,
      name: fromUser.displayName,
      username: fromUser.username,
      avatarUrl: avatarUrl(fromUser.avatarPath),
    },
    signal,
  });
}

/** Automatically cleans up streams or viewers when a browser tab closes its SSE stream. */
export function handlePeerDisconnect(roomId: Room, peerId: string) {
  for (const record of [...activeStreams.values()]) {
    if (record.roomId !== roomId) continue;
    if (record.hostPeerId === peerId) {
      void finishStreamRecord(record);
    } else if (record.viewers.has(peerId)) {
      const viewer = record.viewers.get(peerId)!;
      record.viewers.delete(peerId);
      getHub(roomId).sendToPeer(record.hostPeerId, {
        type: "stream.signal",
        streamId: record.id,
        fromPeerId: peerId,
        fromUser: {
          id: viewer.userId,
          name: viewer.name,
          username: viewer.username,
          avatarUrl: viewer.avatarUrl,
        },
        signal: { kind: "viewer-leave" },
      });
      broadcastRoomStreams(roomId);
    }
  }
}
