import { check } from "./snapshot.mjs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
const dir = process.argv[2];
let previous = -1;
await check(dir, (fraction) => {
  const percent = Math.floor(fraction * 100);
  if (percent !== previous) console.log(percent);
  previous = percent;
});
console.log("migrate");
execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--skip-generate"], {
  env: { ...process.env, DATABASE_URL: "file:" + join(dir, "gosip.db") },
  stdio: ["ignore", "ignore", "inherit"],
});
