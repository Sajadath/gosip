import type { Member, Room, ServerEvent } from "@/shared/chat";
import { singletonMap } from "./json-store";
import { getMembers } from "./members";
import { getRoomInfo } from "./rooms";

type Send = (event: ServerEvent) => void;

class RoomHub {
  private connections = new Map<number, { clientId: string; send: Send }>();
  private nextId = 0;
  private membersTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly room: Room) {}

  private onlineIds() {
    return new Set([...this.connections.values()].map((connection) => connection.clientId));
  }

  async members(): Promise<Member[]> {
    const [records, info] = await Promise.all([getMembers(this.room).list(), getRoomInfo(this.room)]);
    const online = this.onlineIds();
    const ownerId = info?.createdBy?.id;
    return records
      .map((record) => ({
        id: record.id,
        name: record.name,
        joinedAt: record.joinedAt,
        lastSeenAt: online.has(record.id) ? new Date().toISOString() : record.lastSeenAt,
        online: online.has(record.id),
        owner: !!ownerId && record.id === ownerId,
      }))
      .sort((a, b) => Number(b.online) - Number(a.online) || b.lastSeenAt.localeCompare(a.lastSeenAt));
  }

  /** Coalesces bursts (several tabs connecting at once, reconnect storms) into one broadcast. */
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

  /** Call after the member has been recorded in the directory. */
  subscribe(member: { id: string; name: string }, send: Send) {
    const id = this.nextId++;
    const wasOnline = this.onlineIds().has(member.id);
    this.connections.set(id, { clientId: member.id, send });
    if (!wasOnline) this.announceMembers();

    return () => {
      if (!this.connections.delete(id)) return;
      if (this.onlineIds().has(member.id)) return;
      // Last tab closed: stamp "last seen" and tell everyone they went offline.
      void getMembers(this.room)
        .touch(member.id, member.name)
        .catch(() => undefined)
        .finally(() => this.announceMembers());
    };
  }

  publish(event: ServerEvent, options: { exceptClientId?: string } = {}) {
    for (const connection of this.connections.values()) {
      if (options.exceptClientId && connection.clientId === options.exceptClientId) continue;
      try {
        connection.send(event);
      } catch {
        // A broken connection is cleaned up by its own abort handler.
      }
    }
  }
}

const hubs = singletonMap<RoomHub>("__gosipRoomHubs");

export function getHub(room: Room): RoomHub {
  let hub = hubs.get(room);
  if (!hub) {
    hub = new RoomHub(room);
    hubs.set(room, hub);
  }
  return hub;
}
