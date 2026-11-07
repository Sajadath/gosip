import type { Room } from "@/shared/chat";
import { roomPaths } from "./config";
import { JsonStore, singletonMap } from "./json-store";

export interface MemberRecord {
  id: string;
  name: string;
  joinedAt: string;
  lastSeenAt: string;
}

const MAX_MEMBERS = 500;

function parseMembers(raw: unknown): MemberRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is MemberRecord =>
      !!item && typeof item.id === "string" && typeof item.name === "string" && typeof item.joinedAt === "string",
  );
}

/** Everyone who has ever opened the room, i.e. everyone who has access to it. */
class MemberDirectory {
  private store: JsonStore<MemberRecord[]>;

  constructor(room: Room) {
    this.store = new JsonStore(roomPaths(room).membersFile, parseMembers, () => []);
  }

  list() {
    return this.store.read();
  }

  /** Records a visit. Resolves to true when the directory visibly changed (new member or rename). */
  touch(id: string, name: string): Promise<boolean> {
    return this.store.update((all) => {
      const now = new Date().toISOString();
      const index = all.findIndex((member) => member.id === id);
      if (index === -1) {
        const next = [...all, { id, name, joinedAt: now, lastSeenAt: now }]
          .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))
          .slice(0, MAX_MEMBERS);
        return { value: next, result: true };
      }
      const current = all[index];
      const next = all.slice();
      next[index] = { ...current, name, lastSeenAt: now };
      return { value: next, result: current.name !== name };
    });
  }
}

const directories = singletonMap<MemberDirectory>("__gosipMembers");

export function getMembers(room: Room) {
  let directory = directories.get(room);
  if (!directory) {
    directory = new MemberDirectory(room);
    directories.set(room, directory);
  }
  return directory;
}
