import { loadEnvConfig } from "./runtime.mjs";
import { join, resolve } from "node:path";
import { existsSync } from "node:fs";
import { rename, writeFile } from "node:fs/promises";
import { check } from "./snapshot.mjs";
loadEnvConfig(process.cwd());
const root = resolve(process.env.GOSIP_DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || "../data");
const lock = join(root, ".restoring");
if (existsSync(lock)) throw Error("Interrupted restore. Inspect " + lock + " before restarting.");
// A backup scheduled by an older build now requires explicit administrator confirmation.
const legacy = join(root, ".restore");
const staged = join(root, ".verified");
if (existsSync(legacy) && !existsSync(staged)) {
  const meta = await check(legacy);
  await writeFile(
    join(legacy, "verified.json"),
    JSON.stringify({
      id: crypto.randomUUID(),
      name: "Previously uploaded backup",
      created: meta.created,
      size: 0,
    }),
  );
  await rename(legacy, staged);
}
