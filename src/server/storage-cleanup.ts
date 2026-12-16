import { promises as fs } from "node:fs";
import path from "node:path";
import type { Room, StorageStats } from "@/shared/chat";
import { deleteAvatarFile } from "./avatars";
import { AVATARS_DIR, DATA_DIR, DB_PATH, roomPaths } from "./config";
import { ensureDbReady, prisma, reclaimDbSpace } from "./db";

async function fileSize(target: string): Promise<number> {
  const stat = await fs.stat(target).catch(() => null);
  return stat?.isFile() ? stat.size : 0;
}

async function listFilesRecursive(dir: string): Promise<{ fullPath: string; name: string; size: number }[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  const out: { fullPath: string; name: string; size: number }[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await listFilesRecursive(fullPath)));
    } else if (entry.isFile()) {
      const stat = await fs.stat(fullPath).catch(() => null);
      out.push({ fullPath, name: entry.name, size: stat?.size ?? 0 });
    }
  }
  return out;
}

/** Deletes a single uploaded message attachment from disk to free storage immediately. */
export async function deleteUploadFile(room: Room, diskName: string | null | undefined): Promise<void> {
  if (!diskName) return;
  const safe = path.basename(diskName);
  if (!safe || safe.startsWith(".")) return;
  const primary = path.join(roomPaths(room).uploadsDir, safe);
  await fs.rm(primary, { force: true }).catch(() => undefined);
}

/** Deletes all disk assets owned by a deleted room (uploads directory + group avatar) and compacts DB. */
export async function deleteRoomStorage(room: Room, avatarPath?: string | null): Promise<void> {
  if (room !== "public") {
    await fs.rm(roomPaths(room).dir, { recursive: true, force: true }).catch(() => undefined);
  }
  await deleteAvatarFile(avatarPath);
  await reclaimDbSpace(false);
}

/** Deletes every attachment file from a list of messages and reclaims SQLite space. */
export async function deleteMessagesStorage(
  items: { roomId: string; attachmentDiskName: string | null }[],
): Promise<void> {
  await Promise.all(items.map((item) => deleteUploadFile(item.roomId, item.attachmentDiskName)));
  await reclaimDbSpace(false);
}

async function collectReferencedAssets() {
  const [messages, users, rooms] = await Promise.all([
    prisma.message.findMany({
      where: { attachmentDiskName: { not: null } },
      select: { roomId: true, attachmentDiskName: true },
    }),
    prisma.user.findMany({
      where: { avatarPath: { not: null } },
      select: { avatarPath: true },
    }),
    prisma.room.findMany({
      where: { avatarPath: { not: null } },
      select: { avatarPath: true },
    }),
  ]);

  const uploadKeys = new Set<string>();
  for (const msg of messages) {
    if (!msg.attachmentDiskName) continue;
    const safe = path.basename(msg.attachmentDiskName);
    uploadKeys.add(path.resolve(path.join(roomPaths(msg.roomId).uploadsDir, safe)));
  }

  const avatarKeys = new Set<string>();
  for (const u of users) {
    if (u.avatarPath) avatarKeys.add(path.resolve(path.join(AVATARS_DIR, path.basename(u.avatarPath))));
  }
  for (const r of rooms) {
    if (r.avatarPath) avatarKeys.add(path.resolve(path.join(AVATARS_DIR, path.basename(r.avatarPath))));
  }

  return { uploadKeys, avatarKeys, fileCount: messages.length };
}

async function collectDiskAssets() {
  const publicUploads = await listFilesRecursive(path.join(DATA_DIR, "uploads"));
  const roomUploads = await listFilesRecursive(path.join(DATA_DIR, "rooms"));
  const avatars = await listFilesRecursive(AVATARS_DIR);
  return {
    uploads: [...publicUploads, ...roomUploads],
    avatars,
  };
}

export async function computeStorageStats(): Promise<StorageStats> {
  await ensureDbReady();
  const [dbMain, dbWal, dbShm, disk, refs, messageCount, roomCount] = await Promise.all([
    fileSize(DB_PATH),
    fileSize(`${DB_PATH}-wal`),
    fileSize(`${DB_PATH}-shm`),
    collectDiskAssets(),
    collectReferencedAssets(),
    prisma.message.count(),
    prisma.room.count(),
  ]);

  const databaseBytes = dbMain + dbWal + dbShm;
  const uploadsBytes = disk.uploads.reduce((sum, f) => sum + f.size, 0);
  const avatarsBytes = disk.avatars.reduce((sum, f) => sum + f.size, 0);

  let orphanFiles = 0;
  let orphanBytes = 0;

  for (const file of disk.uploads) {
    if (!refs.uploadKeys.has(path.resolve(file.fullPath))) {
      orphanFiles += 1;
      orphanBytes += file.size;
    }
  }
  for (const file of disk.avatars) {
    if (!refs.avatarKeys.has(path.resolve(file.fullPath))) {
      orphanFiles += 1;
      orphanBytes += file.size;
    }
  }

  return {
    databaseBytes,
    uploadsBytes,
    avatarsBytes,
    totalBytes: databaseBytes + uploadsBytes + avatarsBytes,
    messageCount,
    fileCount: refs.fileCount,
    roomCount,
    orphanFiles,
    orphanBytes,
  };
}

/** Removes unreferenced files on disk, prunes expired sessions, and runs SQLite VACUUM to reclaim bytes. */
export async function pruneOrphanedStorage(): Promise<{ freedBytes: number; removedFiles: number; stats: StorageStats }> {
  await ensureDbReady();
  const before = await computeStorageStats();
  const [disk, refs] = await Promise.all([collectDiskAssets(), collectReferencedAssets()]);

  let removedFiles = 0;
  for (const file of disk.uploads) {
    if (!refs.uploadKeys.has(path.resolve(file.fullPath))) {
      await fs.rm(file.fullPath, { force: true }).catch(() => undefined);
      removedFiles += 1;
    }
  }
  for (const file of disk.avatars) {
    if (!refs.avatarKeys.has(path.resolve(file.fullPath))) {
      await fs.rm(file.fullPath, { force: true }).catch(() => undefined);
      removedFiles += 1;
    }
  }

  // Clean up any legacy JSON files only if they aren't needed, keep safe — remove empty room dirs
  const roomsRoot = path.join(DATA_DIR, "rooms");
  const roomEntries = await fs.readdir(roomsRoot, { withFileTypes: true }).catch(() => []);
  const liveRooms = new Set((await prisma.room.findMany({ select: { id: true } })).map((r) => r.id));
  for (const entry of roomEntries) {
    if (entry.isDirectory() && !liveRooms.has(entry.name)) {
      await fs.rm(path.join(roomsRoot, entry.name), { recursive: true, force: true }).catch(() => undefined);
    }
  }

  await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } }).catch(() => undefined);
  await reclaimDbSpace(true);

  const after = await computeStorageStats();
  return {
    freedBytes: Math.max(0, before.totalBytes - after.totalBytes),
    removedFiles,
    stats: after,
  };
}
