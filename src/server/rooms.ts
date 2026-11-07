import { randomInt } from "node:crypto";
import {
  BUILTIN_ROOMS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_PATTERN,
  isBuiltinRoom,
  roomHref,
  type Room,
  type RoomInfo,
} from "@/shared/chat";
import { roomPaths } from "./config";
import { JsonStore, singletonMap } from "./json-store";

interface StoredRoom {
  code: string;
  title: string;
  createdAt: string;
  createdBy: { id: string; name: string };
}

function parseStoredRoom(raw: unknown): StoredRoom | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Partial<StoredRoom>;
  if (typeof value.code !== "string" || typeof value.title !== "string") return null;
  return {
    code: value.code,
    title: value.title,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : new Date(0).toISOString(),
    createdBy: value.createdBy ?? { id: "", name: "Someone" },
  };
}

const stores = singletonMap<JsonStore<StoredRoom | null>>("__gosipRoomStores");

function storeFor(code: string) {
  let store = stores.get(code);
  if (!store) {
    store = new JsonStore(roomPaths(code).roomFile, parseStoredRoom, () => null);
    stores.set(code, store);
  }
  return store;
}

function toInfo(room: StoredRoom): RoomInfo {
  return {
    id: room.code,
    kind: "private",
    title: room.title,
    href: roomHref(room.code),
    createdAt: room.createdAt,
    createdBy: room.createdBy,
  };
}

/** Null when the id is malformed or no such room was ever created. */
export async function getRoomInfo(room: Room): Promise<RoomInfo | null> {
  if (isBuiltinRoom(room)) return BUILTIN_ROOMS[room];
  if (!ROOM_CODE_PATTERN.test(room)) return null;
  const stored = await storeFor(room).read();
  return stored ? toInfo(stored) : null;
}

function generateCode() {
  const chars = Array.from({ length: 12 }, () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)]);
  return `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8).join("")}`;
}

export async function createRoom({
  title,
  creator,
}: {
  title?: string;
  creator: { id: string; name: string };
}): Promise<RoomInfo> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCode();
    const store = storeFor(code);
    const created = await store.update((existing) => {
      if (existing) return { result: null };
      const room: StoredRoom = {
        code,
        title: title || `${creator.name}'s room`,
        createdAt: new Date().toISOString(),
        createdBy: creator,
      };
      return { value: room, result: room };
    });
    if (created) return toInfo(created);
  }
  throw new Error("Could not allocate a room code");
}
