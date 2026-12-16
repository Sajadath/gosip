import type { Member, MemberRole, Room, ServerEvent } from "@/shared/chat";
import { createId } from "@/shared/id";
import { avatarUrl } from "./config";
import { ensureDbReady, prisma } from "./db";

type Send = (event: ServerEvent) => void;
type Close = () => void;

const globalHubs = globalThis as unknown as {
  __gosipRoomHubsV2?: Map<string, RoomHub>;
  __gosipGlobalPresence?: Map<string, number>;
};

const hubs = (globalHubs.__gosipRoomHubsV2 ??= new Map<string, RoomHub>());
const globalPresence = (globalHubs.__gosipGlobalPresence ??= new Map<string, number>());

export function isUserOnline(userId: string): boolean {
  return (globalPresence.get(userId) ?? 0) > 0;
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
          owner: role === "owner",
          online: isOnline,
          joinedAt: row.joinedAt.toISOString(),
          lastSeenAt: isOnline ? new Date().toISOString() : row.user.lastSeenAt.toISOString(),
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
    this.connections.set(peerId, { peerId, userId, send, close });
    globalPresence.set(userId, (globalPresence.get(userId) ?? 0) + 1);
    if (!wasOnline) this.announceMembers();

    const unsubscribe = () => {
      if (!this.connections.delete(peerId)) return;
      onDisconnect?.(peerId);

      const nextCount = (globalPresence.get(userId) ?? 1) - 1;
      if (nextCount <= 0) globalPresence.delete(userId);
      else globalPresence.set(userId, nextCount);

      if (this.onlineIds().has(userId)) return;
      void prisma.user
        .update({ where: { id: userId }, data: { lastSeenAt: new Date() } })
        .catch(() => undefined)
        .finally(() => this.announceMembers());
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

  closeAll(event: ServerEvent) {
    for (const connection of [...this.connections.values()]) {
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
    hubs.delete(this.room);
  }
}

export function getHub(room: Room): RoomHub {
  let hub = hubs.get(room);
  if (!hub) {
    hub = new RoomHub(room);
    hubs.set(room, hub);
  }
  return hub;
}
