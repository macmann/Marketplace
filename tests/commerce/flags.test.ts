import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { pool, query } from "../../lib/db";
import { developmentOnly } from "../../lib/commerce/development";
developmentOnly();
const assisted = Number(process.env.ASSISTED_PORT || 3021);
const disabled = Number(process.env.DISABLED_PORT || 3024);
const tokens: string[] = [];
after(async () => {
  await query("DELETE FROM sessions WHERE token_hash=ANY($1::text[])", [
    tokens,
  ]);
  await pool.end();
});
async function session(name: string) {
  const key = randomBytes(32).toString("hex");
  const digest = createHash("sha256").update(key).digest("hex");
  tokens.push(digest);
  await query(
    "INSERT INTO sessions(token_hash,user_id,expires_at) SELECT $1,id,now()+interval '10 minutes' FROM users WHERE email=$2",
    [digest, name + "@wl.invalid"],
  );
  return "market_session=" + key;
}
test("disabled routes and writes fail closed while root is available", async () => {
  const root = "http://localhost:" + disabled;
  assert.equal((await fetch(root)).status, 200);
  for (const path of ["/admin/merchants", "/open-store"])
    assert.equal((await fetch(root + path)).status, 404);
  const r = await fetch(root + "/admin/merchants", {
    method: "POST",
    headers: { origin: root, cookie: await session("operator") },
    body: new URLSearchParams({ action: "start", key: randomUUID() }),
  });
  assert.equal(r.status, 404);
});
test("assisted mode blocks self-service and merchant admin access for moderators", async () => {
  const root = "http://localhost:" + assisted;
  const cookie = await session("moderator");
  assert.equal(
    (await fetch(root + "/admin/merchants", { headers: { cookie } })).status,
    403,
  );
  const r = await fetch(root + "/open-store", {
    method: "POST",
    headers: { cookie, origin: root },
    body: new URLSearchParams({ action: "start", key: randomUUID() }),
  });
  assert.equal(r.status, 400);
  const admin = await session("operator");
  const key = randomUUID();
  const created = await fetch(root + "/admin/merchants", {
    method: "POST",
    headers: { cookie: admin, origin: root },
    body: new URLSearchParams({ action: "start", key }),
  });
  assert.equal(created.status, 200);
  assert.ok((await created.json()).next.includes(key));
  const other = await fetch(root + "/open-store?id=" + key, {
    headers: { cookie },
  });
  assert.equal(other.status, 404);
});
