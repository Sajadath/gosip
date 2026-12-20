import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { writeFile, readFile, rename, mkdir, rm } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { roots } from "../../scripts/snapshot.mjs";
import { DATA_DIR, DB_PATH } from "./config";
import { database } from "./db";
import { maintenance, report } from "./maintenance";
import { drainConnections } from "./realtime";
import { clearStreams } from "./streams";

export const pending = join(DATA_DIR, ".verified");
export type Verified = { id: string; created: string; name: string; size: number };
export async function verified(): Promise<Verified | null> {
  try {
    return JSON.parse(await readFile(join(pending, "verified.json"), "utf8"));
  } catch {
    return null;
  }
}

function prepare() {
  return new Promise<void>((done, fail) => {
    const child = spawn(process.execPath, ["scripts/prepare.mjs", pending], {
      windowsHide: true,
      stdio: ["ignore", "pipe", "inherit"],
    });
    const lines = createInterface({ input: child.stdout });
    lines.on("line", (line) => {
      if (line === "migrate") report("Updating the database schema", 55);
      else if (/^\d+$/.test(line)) report("Checking backup files", 10 + Math.floor(Number(line) * 0.4));
    });
    child.once("error", fail);
    child.once("close", (code) => (code === 0 ? done() : fail(Error("Backup migration failed"))));
  });
}
async function reconnect() {
  await database.$connect();
  await database.$queryRawUnsafe("PRAGMA journal_mode = WAL");
  await database.$queryRawUnsafe("PRAGMA foreign_keys = ON");
  await database.$queryRawUnsafe("PRAGMA synchronous = NORMAL");
  await database.$queryRawUnsafe("PRAGMA busy_timeout = 5000");
  await database.$transaction([
    database.user.findFirst(),
    database.room.findFirst(),
    database.message.findFirst(),
    database.instanceSetting.findFirst(),
  ]);
}
export async function restore() {
  const lock = join(DATA_DIR, ".restoring");
  const old = join(DATA_DIR, ".before-" + Date.now());
  const moved: [string, string][] = [];
  let locked = false,
    disconnected = false,
    prepared = false;
  async function move(from: string, to: string, name: string) {
    const src = join(from, name),
      dest = join(to, name);
    if (!existsSync(src)) return;
    await rename(src, dest);
    moved.push([dest, src]);
  }
  try {
    const url = process.env.DATABASE_URL;
    if (!url || resolve("prisma", url.slice(5).split("?")[0]) !== DB_PATH)
      throw Error("Unexpected database location");
    await mkdir(old);
    await writeFile(lock, old, { flag: "wx" });
    locked = true;
    const end = Date.now() + 60000;
    while (maintenance.requests) {
      if (Date.now() > end) throw Error("Waiting for outstanding requests timed out");
      await delay(50);
    }
    drainConnections();
    clearStreams();
    report("Validating the snapshot", 10);
    prepared = true;
    await prepare();
    report("Saving the previous database", 65);
    maintenance.sealed = true;
    await database.$queryRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE)");
    await database.$disconnect();
    disconnected = true;
    const names = ["gosip.db", "gosip.db-wal", "gosip.db-shm", "gosip.db-journal", ...roots];
    for (const name of [...names, "savedData.json"]) await move(DATA_DIR, old, name);
    report("Restoring messages and media", 78);
    for (const name of names) await move(pending, DATA_DIR, name);
    report("Checking restored data", 90);
    await reconnect();
    await rename(pending, join(old, "source-manifest"));
    moved.push([join(old, "source-manifest"), pending]);
    await rm(lock);
    maintenance.sealed = false;
    report("Restore complete", 100, false);
  } catch (error) {
    console.error("[restore]", error);
    try {
      if (disconnected) {
        report("Recovering previous data", maintenance.progress.percent, true, true);
        await database.$disconnect();
        // Remove only sidecars created by opening the replacement, never the archived originals.
        if (moved.some(([dest]) => dest === DB_PATH)) {
          for (const suffix of ["-wal", "-shm", "-journal"])
            if (!moved.some(([dest]) => dest === DB_PATH + suffix)) await rm(DB_PATH + suffix, { force: true });
        }
        for (const [from, to] of moved.reverse()) await rename(from, to);
        await reconnect();
      }
      if (prepared && existsSync(pending)) await rename(pending, join(old, "failed"));
      if (locked) await rm(lock);
      maintenance.sealed = false;
      report("Restore failed. Original data retained.", 0, false, true);
    } catch (recovery) {
      console.error("[restore rollback]", recovery);
      report("Recovery requires administrator attention", 0, true, true);
    }
  } finally {
    maintenance.busy = false;
  }
}
