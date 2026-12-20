import type { Member, MemberRole, Room, ServerEvent, UserServerEvent } from "@/shared/chat";
import { createId } from "@/shared/id";
import { avatarUrl } from "./config";
import { ensureDbReady, prisma } from "./db";

type Send = (event: ServerEvent) => void;
type UserSend = (event: UserServerEvent) => void;
type Close = () => void;

interface UserConn {
  connId: string;
  send: UserSend;
  close: Close;
}

const globalHubs = globalThis as unknown as {
  __gosipRoomHubsV2?: Map<string, RoomHub>;
  __gosipUserHubsV1?: Map<string, Map<string, UserConn>>;
  __gosipGlobalPresence?: Map<string, number>;
  __gosipPresenceTimers?: Map<string, ReturnType<typeof setTimeout>>;
};

const hubs = (globalHubs.__gosipRoomHubsV2 ??= new Map<string, RoomHub>());
const userHubs = (globalHubs.__gosipUserHubsV1 ??= new Map<string, Map<string, UserConn>>());
const globalPresence = (globalHubs.__gosipGlobalPresence ??= new Map<string, number>());
const presenceTimers = (globalHubs.__gosipPresenceTimers ??= new Map<string, ReturnType<typeof setTimeout>>());

export function isUserOnline(userId: string): boolean {
  return (globalPresence.get(userId) ?? 0) > 0;
}

export function onlineUserCount(): number {
  let count = 0;
  for (const n of globalPresence.values()) {
    if (n > 0) count += 1;
  }
  return count;
}

/** Immediately closes all global inbox and room SSE connections for a user (used on ban/suspend/delete/revoke). */
export function disconnectUserEverywhere(userId: string) {
  const conns = userHubs.get(userId);
  if (conns) {
    for (const conn of [...conns.values()]) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    userHubs.delete(userId);
  }
  for (const hub of hubs.values()) {
    hub.disconnectUser(userId, { type: "member.kicked", roomId: "", userId, banned: true });
  }
  globalPresence.delete(userId);
}

export function publishToUser(userId: string, event: UserServerEvent) {
  const conns = userHubs.get(userId);
  if (!conns || conns.size === 0) return;
  for (const conn of conns.values()) {
    try {
      conn.send(event);
    } catch {
      // Broken connections clean up on abort.
    }
  }
}

export function publishToUsers(userIds: Iterable<string>, event: UserServerEvent) {
  for (const userId of userIds) {
    publishToUser(userId, event);
  }
}

function schedulePresenceBroadcast(userId: string) {
  const existing = presenceTimers.get(userId);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(async () => {
    presenceTimers.delete(userId);
    if (userHubs.size === 0) return;
    try {
      const online = isUserOnline(userId);
      const lastSeenAt = new Date().toISOString();
      // Find connected peers sharing any room with this user so we only notify relevant clients.
      const myRooms = await prisma.roomMember.findMany({
        where: { userId },
        select: { roomId: true },
      });
      if (myRooms.length === 0) return;
      const roomIds = myRooms.map((r) => r.roomId);
      const connectedUserIds = [...userHubs.keys()].filter((id) => id !== userId);
      if (connectedUserIds.length === 0) return;

      const peerMemberships = await prisma.roomMember.findMany({
        where: {
          roomId: { in: roomIds },
          userId: { in: connectedUserIds },
        },
        select: { userId: true },
        distinct: ["userId"],
      });

      const event: UserServerEvent = { type: "inbox.presence", userId, online, lastSeenAt };
      for (const row of peerMemberships) {
        publishToUser(row.userId, event);
      }

      // Also refresh member lists for active room hubs containing this user
      for (const roomId of roomIds) {
        const hub = hubs.get(roomId);
        if (hub) hub.announceMembers();
      }
    } catch {
      // Best-effort presence update
    }
  }, 200);
  presenceTimers.set(userId, timer);
}

/** Subscribes an authenticated user tab to the global live inbox SSE stream. */
export function subscribeUser(userId: string, send: UserSend, close: Close) {
  const connId = createId(14);
  let conns = userHubs.get(userId);
  if (!conns) {
    conns = new Map<string, UserConn>();
    userHubs.set(userId, conns);
  }
  const wasOnline = isUserOnline(userId);
  conns.set(connId, { connId, send, close });
  globalPresence.set(userId, (globalPresence.get(userId) ?? 0) + 1);

  if (!wasOnline) {
    schedulePresenceBroadcast(userId);
  }

  const unsubscribe = () => {
    const map = userHubs.get(userId);
    if (!map || !map.delete(connId)) return;
    if (map.size === 0) userHubs.delete(userId);

    const nextCount = (globalPresence.get(userId) ?? 1) - 1;
    if (nextCount <= 0) {
      globalPresence.delete(userId);
      void prisma.user
        .update({ where: { id: userId }, data: { lastSeenAt: new Date() } })
        .catch(() => undefined)
        .finally(() => schedulePresenceBroadcast(userId));
    } else {
      globalPresence.set(userId, nextCount);
    }
  };

  return { connId, unsubscribe };
}

class RoomHub {
  private connections = new Map<string, { peerId: string; userId: string; send: Send; close: Close }>();
  private membersTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly room: Room) {}

  onlineIds(): Set<string> {
    return new Set([...this.connections.values()].map((connection) => connection.userId));
  }

  onlineCount(): number {
    return this.onlineIds().size;
  }

  hasPeer(peerId: string, userId?: string): boolean {
    const conn = this.connections.get(peerId);
    if (!conn) return false;
    return userId ? conn.userId === userId : true;
  }

  async members(): Promise<Member[]> {
    await ensureDbReady();
    const rows = await prisma.roomMember.findMany({
      where: { roomId: this.room },
      include: { user: true },
      orderBy: { joinedAt: "asc" },
    });
    const online = this.onlineIds();
    const roleRank: Record<string, number> = { owner: 0, admin: 1, member: 2 };

    return rows
      .map((row) => {
        const isOnline = online.has(row.userId) || isUserOnline(row.userId);
        const role = (row.role === "owner" || row.role === "admin" ? row.role : "member") as MemberRole;
        return {
          id: row.user.id,
          username: row.user.username,
          name: row.user.displayName,
          bio: row.user.bio || undefined,
          avatarUrl: avatarUrl(row.user.avatarPath),
          role,
          canAddMembers: row.canAddMembers,
          owner: role === "owner",
          online: isOnline,
          joinedAt: row.joinedAt.toISOString(),
          lastSeenAt: isOnline ? new Date().toISOString() : row.user.lastSeenAt.toISOString(),
          lastReadAt: row.lastReadAt.toISOString(),
        };
      })
      .sort(
        (a, b) =>
          Number(b.online) - Number(a.online) ||
          (roleRank[a.role] ?? 2) - (roleRank[b.role] ?? 2) ||
          b.lastSeenAt.localeCompare(a.lastSeenAt),
      );
  }

  announceMembers() {
    if (this.membersTimer) return;
    this.membersTimer = setTimeout(async () => {
      this.membersTimer = null;
      try {
        this.publish({ type: "members", members: await this.members() });
      } catch (error) {
        console.error("[realtime] failed to publish members", error);
      }
    }, 150);
  }

  subscribe(userId: string, send: Send, close: Close, onDisconnect?: (peerId: string) => void) {
    const peerId = createId(14);
    const wasOnline = this.onlineIds().has(userId);
    const wasGlobalOnline = isUserOnline(userId);
    this.connections.set(peerId, { peerId, userId, send, close });
    globalPresence.set(userId, (globalPresence.get(userId) ?? 0) + 1);
    if (!wasOnline) this.announceMembers();
    if (!wasGlobalOnline) schedulePresenceBroadcast(userId);

    const unsubscribe = () => {
      if (!this.connections.delete(peerId)) return;
      onDisconnect?.(peerId);

      const nextCount = (globalPresence.get(userId) ?? 1) - 1;
      if (nextCount <= 0) globalPresence.delete(userId);
      else globalPresence.set(userId, nextCount);

      if (this.onlineIds().has(userId)) return;
      if (nextCount <= 0) {
        void prisma.user
          .update({ where: { id: userId }, data: { lastSeenAt: new Date() } })
          .catch(() => undefined)
          .finally(() => {
            this.announceMembers();
            schedulePresenceBroadcast(userId);
          });
      } else {
        this.announceMembers();
      }
    };

    return { peerId, unsubscribe };
  }

  publish(event: ServerEvent, options: { exceptClientId?: string; exceptPeerId?: string } = {}) {
    for (const connection of this.connections.values()) {
      if (options.exceptClientId && connection.userId === options.exceptClientId) continue;
      if (options.exceptPeerId && connection.peerId === options.exceptPeerId) continue;
      try {
        connection.send(event);
      } catch {
        // Broken connections clean up on abort.
      }
    }
  }

  /** Sends a targeted event (e.g., WebRTC SDP/ICE signal) to one specific SSE peer tab. */
  sendToPeer(peerId: string, event: ServerEvent): boolean {
    const connection = this.connections.get(peerId);
    if (!connection) return false;
    try {
      connection.send(event);
      return true;
    } catch {
      return false;
    }
  }

  disconnectUser(userId: string, event: ServerEvent) {
    for (const connection of [...this.connections.values()]) {
      if (connection.userId !== userId) continue;
      try {
        connection.send(event);
      } catch {
        // ignore
      }
      try {
        connection.close();
      } catch {
        // ignore
      }
    }
  }

  closeAll(event?: ServerEvent) {
    if(this.membersTimer)clearTimeout(this.membersTimer)
    for (const connection of [...this.connections.values()]) {
      try {
        if(event)connection.send(event);
      } catch {
        // ignore
      }
      try {
        connection.close();
      } catch {
        // ignore
      }
    }
    hubs.delete(this.room);
  }
}

export function drainConnections(){
 for(const group of userHubs.values())for(const conn of [...group.values()])conn.close()
 for(const hub of hubs.values())hub.closeAll()
 for(const timer of presenceTimers.values())clearTimeout(timer)
 presenceTimers.clear()
 globalPresence.clear()
 userHubs.clear()
}

export function getHub(room: Room): RoomHub {
  let hub = hubs.get(room);
  if (!hub) {
    hub = new RoomHub(room);
    hubs.set(room, hub);
  }
  return hub;
}
