import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";

test("isolated production routes", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "gosip-web-"));
  const file = join(root, "gosip.db");
  const env = {
    ...process.env,
    GOSIP_DATA_DIR: root,
    DATABASE_URL: "file:" + file,
    GOSIP_ADMIN_USERNAMES: "alice,moderator",
    ADMIN_USERNAME: "testroot",
    ADMIN_PASSWORD: "root-test-password",
    NODE_ENV: "production",
  };
  new DatabaseSync(file).close();
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--skip-generate"], { env });
  const port = 41000 + Math.floor(Math.random() * 10000);
  const base = "http://127.0.0.1:" + port + "/api/";
  const server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    { env, stdio: "inherit" },
  );
  t.after(async () => {
    if (server.exitCode === null) {
      const done = once(server, "exit");
      server.kill();
      await done;
    }
    await rm(root, { recursive: true, force: true, maxRetries: 4 });
  });
  for (let i = 0; i < 50; i++) {
    if (await fetch(base + "auth/me").catch(() => null)) break;
    await wait(200);
  }
  let cookie = "";
  async function api(path, data, expected = 200) {
    const res = await fetch(base + path, {
      method: data === undefined ? "GET" : "POST",
      headers: { cookie, "Content-Type": "application/json", "x-gosip-restore": "replace" },
      body: Buffer.isBuffer(data) ? data : JSON.stringify(data),
    });
    if (res.status !== expected) assert.fail(path + ": " + res.status + " " + (await res.text()).slice(0, 200));
    if (res.headers.has("set-cookie")) cookie = res.headers.get("set-cookie").split(";")[0];
    return res.headers.get("content-type").includes("gzip") ? Buffer.from(await res.arrayBuffer()) : res.json();
  }
  await api("admin/backup", undefined, 401);
  const register = (username) => ({ username, password: "testing-only", displayName: username });
  await api("auth/register", register("alice"), 201);
  const admin = cookie;
  const rooms=await api("admin/rooms")
  assert.equal(rooms.items.some(r=>r.kind==="saved"),false)
  assert.equal(rooms.total,1)
  assert.ok((await api("rooms")).rooms.some(r=>r.kind==="saved"))
  const mod = (await api("auth/register", register("moderator"), 201)).user;
  cookie = admin;
  const manage = (status) =>
    fetch(base + "admin/users/" + mod.id, {
      method: "PATCH",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
  assert.equal((await manage("deactivated")).status, 403);
  await api("admin/login", { username: "testroot", password: "root-test-password" });
  const rootAdmin = cookie;
  assert.equal((await manage("deactivated")).status, 200);
  cookie = "";
  await api("auth/login", register("moderator"), 403);
  cookie = rootAdmin;
  assert.equal((await manage("active")).status, 200);
  cookie = admin;
  const group = (await api("rooms", { title: "Test room", password: "test-room-password" }, 201)).room;
  const moderateRoom = (change) => api("admin/rooms", { id: group.id, change });
  await moderateRoom({ action: "edit", title: "Updated group" });
  assert.equal((await api("admin/rooms?q=Updated")).total, 1);
  await moderateRoom({ action: "suspend", minutes: 60 });
  await api("chat/" + group.id + "/messages", { text: "blocked" }, 403);
  await moderateRoom({ action: "activate" });
  await api("chat/" + group.id + "/messages", { text: "allowed" }, 201);
  await moderateRoom({ action: "deactivate" });
  await api("chat/" + group.id + "/messages", undefined, 403);
  assert.equal((await api("history?q=allowed")).items.length, 0);
  await moderateRoom({ action: "delete" });
  assert.equal((await api("admin/rooms?q=Updated")).total, 0);
  const checkName = (username, status) => api("auth/availability", { username, displayName: "Test" }, status);
  await checkName("@ALICE", 409);
  await checkName("bad name", 400);
  assert.equal((await checkName("carol", 200)).inviteRequired, false);
  await api("admin/system", "closed");
  await checkName("carol", 403);
  await api("auth/register", register("bob"), 403);
  const code = "friends-2026";
  const invite = await api("admin/invites", { code }, 201);
  await api("admin/invites", { code }, 409);
  assert.equal((await api("admin/invites?q=alice&status=active")).items[0].code, code);
  await api("admin/system", "invite");
  assert.equal((await checkName("carol", 200)).inviteRequired, true);
  const edit = async (method, enabled) => {
    const response = await fetch(base + "admin/invites", {
      method,
      headers: { cookie },
      body: JSON.stringify({ id: invite.id, enabled }),
    });
    assert.equal(response.status, 200);
  };
  const signup = { ...register("carol"), invite: code };
  await edit("PATCH", false);
  await api("auth/register", signup, 403);
  assert.equal((await api("admin/invites?status=disabled&q=friends")).items.length, 1);
  await edit("PATCH", true);
  await api("auth/register", signup, 201);
  await api("admin/invites", undefined, 401);
  cookie = admin;
  assert.equal((await api("admin/invites?q=friends")).items[0].uses, 1);
  await edit("DELETE");
  await api("auth/register", { ...register("dave"), invite: code }, 403);
  await api("admin/system", "open");
  await api("history", { room: "public", pinned: true });
  assert.ok((await api("push")).publicKey);
  await api("auth/register", register("bob"), 201);
  await api("chat/public/messages", { text: "hello @alice" }, 201);
  assert.equal((await api("history?q=hello")).items.length, 1);
  await api("board?room=public", {
    color: "#123456",
    points: [
      [1, 2],
      [3, 4],
    ],
    width: 3,
  });
  await api("admin/backup", undefined, 401);
  const bob = cookie;
  cookie = admin;
  assert.equal((await api("board?room=public&after=0")).length, 1);
  const count = await api("history?room=public&kind=catch&since=2020-01-01");
  assert.equal(count.mentions, 1);
  assert.equal(count.messages, 1);
  assert.equal(count.polls, 0);
  cookie = bob;
  await api("chat/public/messages", { text: "[Poll] Lunch?\nPasta\nSoup" }, 201);
  cookie = admin;
  assert.equal((await api("history?room=public&kind=catch&since=2020-01-01")).polls, 1);
  const { default: sharp } = await import("sharp");
  const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: "red" } })
    .gif()
    .toBuffer();
  await api("clips?kind=gif&name=test.gif", gif);
  assert.equal((await api("clips")).length, 1);
  const archive = await api("admin/backup");
  await api("admin/backup", Buffer.from("unrelated"), 400);
  const verified = await api("admin/backup", archive);
  assert.equal((await api("admin/system")).pending.id, verified.id);
  await api("chat/public/messages", { text: "afterarchive" }, 201);
  const apply = (id) =>
    fetch(base + "admin/backup", { method: "PATCH", headers: { cookie, "x-gosip-restore": id } });
  assert.equal((await apply("wrong")).status, 409);
  assert.equal((await apply(verified.id)).status, 202);
  assert.equal((await api("maintenance")).active, true);
  await api("chat/public/messages", { text: "duringrestore" }, 503);
  const page = await fetch(base.replace("/api/", "/chat"), { redirect: "manual" });
  assert.match(page.headers.get("location") || "", /restoring/);
  async function finish() {
    for (let i = 0; i < 200; i++) {
      const status = await api("maintenance");
      if (!status.active) return status;
      await wait(100);
    }
    throw Error("restore timeout");
  }
  const finished = await finish();
  assert.equal(finished.percent, 100);
  assert.equal((await api("history?q=afterarchive")).items.length, 0);
  assert.equal((await api("history?q=hello")).items.length, 1);
  await api("chat/public/messages", { text: "workingagain" }, 201);
  assert.equal((await api("admin/system")).pending, null);
  const damaged = await api("admin/backup", archive);
  await writeFile(join(root, ".verified", "gosip.db"), "tampered");
  assert.equal((await apply(damaged.id)).status, 202);
  assert.equal((await finish()).failed, true);
  assert.equal((await api("history?q=workingagain")).items.length, 1);
});
