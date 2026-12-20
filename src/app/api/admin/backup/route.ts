import { requireAdmin } from "@/server/auth";
import { ensureDbReady, prisma } from "@/server/db";
import { DATA_DIR } from "@/server/config";
import { handler, json, HttpError } from "@/server/http";
import { pack, unpack } from "../../../../../scripts/snapshot.mjs";
import { mkdtemp, rename, rm, stat, writeFile } from "node:fs/promises";
import { maintenance, report } from "@/server/maintenance";
import { pending, restore, verified } from "@/server/restore";
import { createReadStream } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";

export const PATCH = handler(async (request: Request) => {
  await requireAdmin(request);
  const file = await verified();
  if (!file || request.headers.get("x-gosip-restore") !== file.id)
    throw new HttpError(409, "Verify this backup again.");
  if (maintenance.busy || maintenance.progress.active) throw new HttpError(409, "Backup operation in progress");
  maintenance.busy = true;
  maintenance.progress.job = crypto.randomUUID();
  report("Pausing activity", 2);
  void restore();
  return json({ job: maintenance.progress.job }, { status: 202 });
});
async function run(request: Request) {
  await requireAdmin(request);
  await ensureDbReady();
  if (maintenance.busy) throw new HttpError(409, "Backup in progress");
  maintenance.busy = true;
  let temp: string | undefined;
  try {
    if (request.method === "DELETE") {
      await rm(pending, { recursive: true, force: true });
      return json({ ok: true });
    }
    temp = await mkdtemp(join(DATA_DIR, ".backup-"));
    const dir = temp;
    if (request.method === "POST") {
      if (!request.body || request.headers.get("x-gosip-restore") !== "replace")
        throw new HttpError(400, "Missing confirmation");
      if (await stat(pending).catch(() => null)) throw new HttpError(409, "Restore already scheduled");
      const created = await unpack(
        Readable.fromWeb(request.body as Parameters<typeof Readable.fromWeb>[0]),
        dir,
      ).catch((e) => {
        console.error(e);
        throw new HttpError(400, "Backup failed validation. Check archive and disk space.");
      });
      const info = {
        created,
        id: crypto.randomUUID(),
        name: decodeURIComponent(request.headers.get("x-file-name") || "gosip.tar.gz").slice(0, 240),
        size: Number(request.headers.get("content-length")) || 0,
      };
      await writeFile(join(dir, "verified.json"), JSON.stringify(info), { flag: "wx" });
      await rename(dir, pending);
      return json(info);
    }
    const db = join(dir, "gosip.db");
    await prisma.$executeRawUnsafe("VACUUM INTO '" + db.replaceAll("'", "''") + "'");
    await pack(DATA_DIR, dir);
    const file = join(dir, "backup.tar.gz");
    const size = (await stat(file)).size;
    const stream = createReadStream(file);
    stream.once("close", () => void rm(dir, { recursive: true, force: true }));
    temp = undefined;
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      headers: {
        "Content-Disposition": 'attachment; filename="gosip-' + Date.now() + '.tar.gz"',
        "Content-Type": "application/gzip",
        "Cache-Control": "no-store",
        "Content-Length": String(size),
      },
    });
  } finally {
    maintenance.busy = false;
    if (temp) await rm(temp, { recursive: true, force: true });
  }
}
export const GET = handler(run);
export const POST = handler(run);
export const DELETE = handler(run);
