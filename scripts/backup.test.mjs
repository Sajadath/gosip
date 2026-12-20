import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtemp, writeFile, mkdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createReadStream } from "node:fs";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { pack, unpack, check } from "./snapshot.mjs";

test("stage legacy backup without replacing live data; migrate old schema", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "gosip-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, "gosip.db"),
    env = { ...process.env, GOSIP_DATA_DIR: root, DATABASE_URL: "file:" + file };
  new DatabaseSync(file).close();
  const work = join(root, "work"),
    pending = join(root, ".restore");
  for (const dir of [work, pending, join(root, "uploads")]) await mkdir(dir);
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--skip-generate"], { env });
  const db = new DatabaseSync(file);
  db.exec(`DROP TABLE "Clip"; ALTER TABLE RoomMember DROP COLUMN pinnedAt;
 INSERT INTO Room (id,kind,title) VALUES ('public','lounge','Lobby');
 INSERT INTO Message (id,roomId,senderName,text,attachmentDiskName) VALUES ('m','public','Alice','hello','example.txt')`);
  db.prepare("VACUUM INTO ?").run(join(work, "gosip.db"));
  db.exec("DELETE FROM Message");
  db.close();
  await writeFile(join(root, "uploads/example.txt"), "example");
  await pack(root, work);
  await unpack(createReadStream(join(work, "backup.tar.gz")), pending);
  await writeFile(join(pending, "uploads/example.txt"), "corrupted");
  await assert.rejects(check(pending));
  await writeFile(join(pending, "uploads/example.txt"), "example");
  await writeFile(join(root, "uploads/example.txt"), "previous");
  execFileSync(process.execPath, ["scripts/restore.mjs"], { env });
  const staged = join(root, ".verified");
  execFileSync(process.execPath, ["scripts/prepare.mjs", staged], { env });
  const restored = new DatabaseSync(join(staged, "gosip.db"));
  assert.equal(restored.prepare("SELECT text FROM Message").get().text, "hello");
  restored.prepare("SELECT pinnedAt FROM RoomMember").all();
  restored.prepare("SELECT id FROM Clip").all();
  restored.close();
  assert.equal(await readFile(join(staged, "uploads/example.txt"), "utf8"), "example");
  assert.equal(await readFile(join(root, "uploads/example.txt"), "utf8"), "previous");
});
