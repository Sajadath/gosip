import fs from "node:fs/promises";
import { createReadStream, existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { create, extract } from "tar";
import { Readable } from "node:stream";

export const roots = ["uploads", "rooms", "avatars", "backgrounds"];
const safe = (name) =>
  /^(gosip\.db|manifest\.json|(?:rooms|uploads|avatars|backgrounds)(?:\/[^/:\\\x00]+)*)$/.test(name) &&
  name.split("/").every((p) => !p.startsWith(".") && !/[. ]$/.test(p));

async function digest(file) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

export async function check(dir, progress = (_fraction) => {}) {
  const meta = JSON.parse(await fs.readFile(join(dir, "manifest.json"), "utf8"));
  if (meta.format !== "gosip" || meta.version !== 1 || !meta.files?.["gosip.db"])
    throw Error("Unsupported backup");
  const count=Object.keys(meta.files).length
  let index=0
  for (const [name, sum] of Object.entries(meta.files)) {
    if (!safe(name) || (await digest(join(dir, name))) !== sum) throw Error("Invalid file checksum");
    progress(++index/count)
  }
  const db = new DatabaseSync(join(dir, "gosip.db"), { readOnly: true });
  try {
    db.exec("PRAGMA trusted_schema=OFF");
    if (
      db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok" ||
      db.prepare("PRAGMA foreign_key_check").get()
    )
      throw Error("Database integrity failure");
    for (const table of ["User", "Room", "RoomMember", "Message"])
      db.prepare('SELECT id FROM "' + table + '" LIMIT 1').get();
    for (const [table, column, folder] of [
      ["User", "avatarPath", "avatars"],
      ["Room", "avatarPath", "avatars"],
      ["User", "chatBgPath", "backgrounds"],
    ]) {
      for (const { asset } of db
        .prepare("SELECT " + column + ' AS asset FROM "' + table + '" WHERE ' + column + " IS NOT NULL")
        .iterate()) {
        if (asset && !meta.files[folder + "/" + asset]) throw Error("Missing profile asset");
      }
    }
    for (const row of db
      .prepare("SELECT roomId,attachmentDiskName FROM Message WHERE attachmentDiskName IS NOT NULL")
      .iterate()) {
      const name =
        (row.roomId === "public" ? "" : "rooms/" + row.roomId + "/") + "uploads/" + row.attachmentDiskName;
      if (!meta.files[name]) throw Error("Missing attachment: " + name);
    }
  } finally {
    db.close();
  }
  return meta;
}

export async function pack(root, dir) {
  const files = { "gosip.db": await digest(join(dir, "gosip.db")) };
  async function collect(name) {
    const source = join(root, name),
      dest = join(dir, name);
    if (!safe(name)) throw Error("Unsupported name");
    const stat = await fs.lstat(source);
    if (stat.isDirectory()) {
      await fs.mkdir(dest);
      for (const child of await fs.readdir(source)) await collect(name + "/" + child);
    } else if (stat.isFile()) {
      await fs.copyFile(source, dest);
      files[name] = await digest(dest);
    } else throw Error("Unsupported file");
  }
  for (const name of roots) if (existsSync(join(root, name))) await collect(name);
  await fs.writeFile(
    join(dir, "manifest.json"),
    JSON.stringify({ format: "gosip", version: 1, created: new Date(), files }),
  );
  await check(dir);
  await create({ file: join(dir, "backup.tar.gz"), cwd: dir, gzip: true, portable: true, strict: true }, [
    "manifest.json",
    ...Object.keys(files),
  ]);
}

export async function unpack(input, dir) {
  const seen = new Set();
  const stats = await fs.statfs(dir);
  let budget = Math.min(
    stats.bavail * stats.bsize * 0.8,
    Number(process.env.GOSIP_RESTORE_LIMIT) || 100 * 1024 ** 3,
  );
  let invalid = false;
  await extract({
    input: Readable.toWeb(input),
    cwd: dir,
    strict: true,
    preserveOwner: false,
    noChmod: true,
    filter(name, entry) {
      if (
        entry.type !== "File" ||
        !safe(name) ||
        seen.has(name) ||
        (budget -= entry.size) < 0 ||
        seen.size > 1000000 ||
        (name === "manifest.json" && entry.size > 64 * 1024 ** 2)
      ) {
        invalid = true;
        return false;
      }
      seen.add(name);
      return true;
    },
  });

  if (invalid) throw Error("Invalid archive entry or insufficient space");
  const meta = await check(dir);
  if (Object.keys(meta.files).length + 1 !== seen.size) throw Error("Unexpected files");
  return meta.created;
}
