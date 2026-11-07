import path from "node:path";
import type { Room } from "@/shared/chat";

export const DATA_DIR = process.env.GOSIP_DATA_DIR
  ? path.resolve(process.env.GOSIP_DATA_DIR)
  : path.join(process.cwd(), "../data");

function roomDir(room: Room) {
  if (room === "public") return DATA_DIR;
  if (room === "private") return path.join(DATA_DIR, "pv");
  return path.join(DATA_DIR, "rooms", room);
}

export function roomPaths(room: Room) {
  const dir = roomDir(room);
  return {
    dir,
    messagesFile: path.join(dir, "savedData.json"),
    membersFile: path.join(dir, "members.json"),
    roomFile: path.join(dir, "room.json"),
    uploadsDir: path.join(dir, "uploads"),
  };
}

export function fileUrl(room: Room, fileName: string) {
  return `/api/chat/${room}/files/${encodeURIComponent(fileName)}`;
}
