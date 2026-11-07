import { LIMITS, type Room } from "@/shared/chat";
import { roomPaths } from "./config";
import { HttpError } from "./http";
import { JsonStore, singletonMap } from "./json-store";

/**
 * On-disk record. The shape is kept backwards compatible with the original
 * `savedData.json` format so existing data keeps working; new fields are optional.
 */
export interface StoredMessage {
  id: string;
  value: string;
  name: string;
  date: string;
  senderId?: string;
  downloadAbleContent?: {
    link: string;
    filename: string;
    fileSize?: number;
    originalName?: string;
    mime?: string;
    width?: number;
    height?: number;
    duration?: number;
    placeholder?: string;
    voice?: boolean;
    waveform?: number[];
  };
  replyTo?: {
    id: string;
    name: string;
    chatMessage?: string;
    downloadAbleContentLink?: string;
    voice?: boolean;
  };
  /** emoji -> people who reacted with it, in reaction order. */
  reactions?: Record<string, { id: string; name: string }[]>;
}

function isStoredMessage(value: unknown): value is StoredMessage {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return typeof v.id === "string" && typeof v.date === "string";
}

export interface ListResult {
  items: StoredMessage[];
  nextCursor: string | null;
}

const CURSOR_SEPARATOR = "|";

function encodeCursor(message: StoredMessage) {
  return `${message.date}${CURSOR_SEPARATOR}${message.id}`;
}

class MessageRepository {
  private store: JsonStore<StoredMessage[]>;

  constructor(room: Room) {
    this.store = new JsonStore(
      roomPaths(room).messagesFile,
      (raw) => (Array.isArray(raw) ? raw.filter(isStoredMessage) : []),
      () => [],
    );
  }

  async list({ cursor, limit }: { cursor?: string; limit: number }): Promise<ListResult> {
    const all = await this.store.read();
    let end = all.length;

    if (cursor) {
      const separator = cursor.lastIndexOf(CURSOR_SEPARATOR);
      const cursorDate = separator === -1 ? "" : cursor.slice(0, separator);
      const cursorId = separator === -1 ? cursor : cursor.slice(separator + 1);
      const index = all.findIndex((message) => message.id === cursorId);
      if (index !== -1) {
        end = index;
      } else {
        // The cursor message was deleted meanwhile; fall back to its timestamp.
        const byDate = all.findIndex((message) => message.date >= cursorDate);
        end = byDate === -1 ? all.length : byDate;
      }
    }

    const start = Math.max(0, end - limit);
    const items = all.slice(start, end);
    return { items, nextCursor: start > 0 && items.length > 0 ? encodeCursor(items[0]) : null };
  }

  async get(id: string) {
    const all = await this.store.read();
    return all.find((message) => message.id === id);
  }

  /** Idempotent: re-sending a message with an existing id returns the stored one. */
  create(message: StoredMessage): Promise<{ message: StoredMessage; created: boolean }> {
    return this.store.update<{ message: StoredMessage; created: boolean }>((all) => {
      const existing = all.find((item) => item.id === message.id);
      if (existing) return { result: { message: existing, created: false } };
      return { value: [...all, message], result: { message, created: true } };
    });
  }

  remove(id: string): Promise<StoredMessage | undefined> {
    return this.store.update((all) => {
      const target = all.find((item) => item.id === id);
      if (!target) return { result: undefined };
      return { value: all.filter((item) => item.id !== id), result: target };
    });
  }

  /** Adds the reaction, or removes it when this person already reacted with the same emoji. */
  toggleReaction(id: string, emoji: string, user: { id: string; name: string }) {
    return this.store.update((all) => {
      const index = all.findIndex((item) => item.id === id);
      if (index === -1) throw new HttpError(404, "Message not found");

      const target = all[index];
      const reactions = { ...target.reactions };
      const users = reactions[emoji] ?? [];
      const already = users.some((entry) => entry.id === user.id);

      if (already) {
        const rest = users.filter((entry) => entry.id !== user.id);
        if (rest.length > 0) reactions[emoji] = rest;
        else delete reactions[emoji];
      } else {
        if (!reactions[emoji] && Object.keys(reactions).length >= LIMITS.maxReactionsPerMessage) {
          throw new HttpError(422, "This message has too many different reactions");
        }
        reactions[emoji] = [...users, user];
      }

      const updated: StoredMessage = { ...target, reactions };
      if (Object.keys(reactions).length === 0) delete updated.reactions;
      const next = all.slice();
      next[index] = updated;
      return { value: next, result: updated };
    });
  }
}

const repositories = singletonMap<MessageRepository>("__gosipMessageRepos");

export function getRepository(room: Room): MessageRepository {
  let repo = repositories.get(room);
  if (!repo) {
    repo = new MessageRepository(room);
    repositories.set(room, repo);
  }
  return repo;
}
