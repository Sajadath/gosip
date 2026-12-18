import path from "node:path";
import type { Room } from "@/shared/chat";

export const DATA_DIR = process.env.GOSIP_DATA_DIR
  ? path.resolve(process.env.GOSIP_DATA_DIR)
  : process.env.RAILWAY_VOLUME_MOUNT_PATH
    ? path.resolve(process.env.RAILWAY_VOLUME_MOUNT_PATH)
    : path.join(process.cwd(), "../data");

export const AVATARS_DIR = path.join(DATA_DIR, "avatars");
export const BACKGROUNDS_DIR = path.join(DATA_DIR, "backgrounds");
export const DB_PATH = path.join(DATA_DIR, "gosip.db");

function roomDir(room: Room) {
  if (room === "public") return DATA_DIR;
  return path.join(DATA_DIR, "rooms", room);
}

export function roomPaths(room: Room) {
  const dir = roomDir(room);
  return {
    dir,
    legacyMessagesFile: path.join(dir, "savedData.json"),
    uploadsDir: path.join(dir, "uploads"),
  };
}

export function fileUrl(room: Room, fileName: string) {
  return `/api/chat/${encodeURIComponent(room)}/files/${encodeURIComponent(fileName)}`;
}

export function avatarUrl(avatarPath: string | null | undefined): string | null {
  if (!avatarPath) return null;
  return `/api/avatars/${encodeURIComponent(avatarPath)}`;
}

export function backgroundUrl(bgPath: string | null | undefined): string | null {
  if (!bgPath) return null;
  return `/api/backgrounds/${encodeURIComponent(bgPath)}`;
}
