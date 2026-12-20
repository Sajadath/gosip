import { PrismaClient } from "@prisma/client";
import {maintenance} from "./maintenance"
import { promises as fs } from "node:fs";
import path from "node:path";
import { BUILTIN_ROOMS, PUBLIC_LOUNGE_ID } from "@/shared/chat";
import { fileKind } from "@/shared/files";
import { AVATARS_DIR, BACKGROUNDS_DIR, DATA_DIR, roomPaths } from "./config";

const globalForPrisma = globalThis as unknown as {
  __gosipPrisma?: PrismaClient;
  __gosipDbReady?: Promise<void>;
  __gosipShutdownHook?: boolean;
};

export const database =
  globalForPrisma.__gosipPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

globalForPrisma.__gosipPrisma = database;
// Detached presence tasks and server-rendered pages must not reopen SQLite during the swap.
export const prisma = database.$extends({query:{$allOperations({args,query}){
 if(maintenance.sealed)throw Error('Restore in progress')
 return query(args)
}}})

interface LegacyStoredMessage {
  id: string;
  value?: string;
  name?: string;
  date?: string;
  downloadAbleContent?: {
    filename?: string;
    originalName?: string;
    fileSize?: number;
    mime?: string;
    width?: number;
    height?: number;
    duration?: number;
    placeholder?: string;
    voice?: boolean;
    waveform?: number[];
  };
  replyTo?: {
    id?: string;
    name?: string;
    chatMessage?: string;
    downloadAbleContentLink?: string;
    voice?: boolean;
  };
}

async function importLegacyPublicMessages() {
  const existingCount = await prisma.message.count({ where: { roomId: PUBLIC_LOUNGE_ID } });
  if (existingCount > 0) return;

  const legacyPath = roomPaths(PUBLIC_LOUNGE_ID).legacyMessagesFile;
  const raw = await fs.readFile(legacyPath, "utf8").catch(() => null);
  if (!raw) return;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return;
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return;

  const records = parsed.filter(
    (item): item is LegacyStoredMessage =>
      !!item && typeof item === "object" && typeof (item as LegacyStoredMessage).id === "string",
  );

  for (const item of records) {
    const file = item.downloadAbleContent;
    const diskName = file?.filename ? path.basename(file.filename) : null;
    const originalName = file?.originalName || diskName;
    const kind = diskName
      ? file?.voice
        ? "audio"
        : fileKind(originalName || diskName, file?.mime)
      : null;

    const replyLink = item.replyTo?.downloadAbleContentLink;
    const replyDiskName = replyLink ? path.posix.basename(replyLink.split("?")[0]) : null;
    const createdAt = item.date && !Number.isNaN(Date.parse(item.date)) ? new Date(item.date) : new Date();

    await prisma.message
      .upsert({
        where: { id: item.id },
        update: {},
        create: {
          id: item.id,
          roomId: PUBLIC_LOUNGE_ID,
          senderId: null,
          senderName: (item.name || "Anonymous").slice(0, 32),
          text: typeof item.value === "string" ? item.value : "",
          createdAt,
          attachmentDiskName: diskName,
          attachmentOriginalName: originalName,
          attachmentKind: kind,
          attachmentSize: typeof file?.fileSize === "number" ? Math.round(file.fileSize) : null,
          attachmentMime: file?.mime ?? null,
          attachmentWidth: typeof file?.width === "number" ? Math.round(file.width) : null,
          attachmentHeight: typeof file?.height === "number" ? Math.round(file.height) : null,
          attachmentDuration: typeof file?.duration === "number" ? file.duration : null,
          attachmentPlaceholder: file?.placeholder ?? null,
          attachmentVoice: Boolean(file?.voice),
          attachmentWaveform: Array.isArray(file?.waveform) ? JSON.stringify(file.waveform) : null,
          replyToId: item.replyTo?.id ?? null,
          replyToName: item.replyTo?.name ?? null,
          replyToText: item.replyTo?.chatMessage ?? null,
          replyToAttachmentDiskName: replyDiskName,
          replyToAttachmentFileName: replyDiskName,
          replyToAttachmentKind: replyDiskName ? (item.replyTo?.voice ? "audio" : fileKind(replyDiskName)) : null,
          replyToAttachmentVoice: Boolean(item.replyTo?.voice),
        },
      })
      .catch(() => undefined);
  }
}

async function initializeDatabase() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(AVATARS_DIR, { recursive: true });
  await fs.mkdir(BACKGROUNDS_DIR, { recursive: true });

  await prisma.$queryRawUnsafe("PRAGMA journal_mode = WAL;");
  await prisma.$queryRawUnsafe("PRAGMA foreign_keys = ON;");
  await prisma.$queryRawUnsafe("PRAGMA synchronous = NORMAL;");
  await prisma.$queryRawUnsafe("PRAGMA busy_timeout = 5000;");
  await prisma.$queryRawUnsafe("PRAGMA auto_vacuum = INCREMENTAL;");

  await prisma.room.upsert({
    where: { id: PUBLIC_LOUNGE_ID },
    update: {},
    create: {
      id: PUBLIC_LOUNGE_ID,
      kind: "lounge",
      title: BUILTIN_ROOMS.public.title,
      description: "Public community room for everyone on Gosip.",
    },
  });

  await importLegacyPublicMessages();

  // Optional: sync GOSIP_ADMIN_USERNAMES env var if explicitly configured.
  const envAdmins = (process.env.GOSIP_ADMIN_USERNAMES ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase().replace(/^@+/, ""))
    .filter(Boolean);
  if (envAdmins.length > 0) {
    await prisma.user.updateMany({
      where: { username: { in: envAdmins } },
      data: { isAdmin: true },
    });
  }

  // Silent server-side housekeeping: prune expired sessions, orphaned files, and compact freed pages.
  const runHousekeeping = async () => {
    if(maintenance.progress.active)return
    maintenance.requests++
    try {
      const { pruneOrphanedStorage } = await import("./storage-cleanup");
      await pruneOrphanedStorage();
    } catch {
      // Never block server startup on background cleanup
    }finally{maintenance.requests--}
  };
  void runHousekeeping();
  const timer = setInterval(() => void runHousekeeping(), 6 * 60 * 60 * 1000);
  timer.unref?.();

  // Flush SQLite WAL into main gosip.db before container shutdown on redeploy.
  if (!globalForPrisma.__gosipShutdownHook) {
    globalForPrisma.__gosipShutdownHook = true;
    const shutdown = async (signal: string) => {
      try {
        await prisma.$queryRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE);");
        await prisma.$disconnect();
      } catch {
        // ignore errors during shutdown
      } finally {
        process.exit(signal === "SIGTERM" ? 0 : 130);
      }
    };
    process.once("SIGTERM", () => void shutdown("SIGTERM"));
    process.once("SIGINT", () => void shutdown("SIGINT"));
  }
}

export function ensureDbReady(): Promise<void> {
  if (!globalForPrisma.__gosipDbReady) {
    globalForPrisma.__gosipDbReady = initializeDatabase().catch((error) => {
      globalForPrisma.__gosipDbReady = undefined;
      throw error;
    });
  }
  return globalForPrisma.__gosipDbReady;
}

/** Reclaims freed SQLite pages back to the OS filesystem after deletions. */
export async function reclaimDbSpace(fullVacuum = false): Promise<void> {
  try {
    if (fullVacuum) {
      await prisma.$executeRawUnsafe("VACUUM;");
      await prisma.$queryRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE);");
    } else {
      await prisma.$executeRawUnsafe("PRAGMA incremental_vacuum(200);");
    }
  } catch (error) {
    console.warn("[db] space reclaim skipped:", (error as Error).message);
  }
}
