import { developmentOnly } from "../lib/commerce/development";
import { pool, query } from "../lib/db";
import { configuration } from "../lib/mobile/configuration";
import { operate } from "../lib/mobile/operator";
import assert from "node:assert/strict";
developmentOnly();
const base =
  "http://localhost:" +
  Number(process.env.STORE_TEST_PORT || 3030) +
  "/api/v1/";
try {
  const [{ id: actor }] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  const stores = await query(
    "select id,slug from stores where slug ~ '^bench-[0-9]+$' order by slug limit 1000",
  );
  assert.equal(stores.length, 1000, "Run scripts/store-benchmark.ts first");
  const apps: { id: string; store: string; tag?: string }[] = [];
  for (const s of stores) {
    const identifier = "online.zaysine.shops." + s.slug.replace("-", "");
    let [a] = await query(
      "select id,store_id from mobile_applications where platform='ANDROID' and identifier=$1",
      [identifier],
    );
    if (!a) {
      const result = await operate(actor, {
        action: "register",
        audience: "CUSTOMER",
        platform: "ANDROID",
        channel: "PRODUCTION",
        storeId: s.id,
        name: s.slug,
        identifier,
      });
      assert.ok(result.id);
      const id = result.id;
      await operate(actor, { action: "draft", id, template: "boutique.v1" });
      await operate(actor, { action: "publish", id, revision: 1 });
      await operate(actor, { action: "status", id, status: "ACTIVE" });
      a = { id, store_id: s.id };
    }
    assert.equal(a.store_id, s.id);
    apps.push({ id: a.id, store: s.id });
  }
  await query("ANALYZE mobile_applications");
  await query("ANALYZE mobile_configuration_revisions");
  async function measure(
    name: string,
    task: (app: (typeof apps)[number]) => Promise<number>,
  ) {
    const times: number[] = [],
      bytes: number[] = [];
    let errors = 0;
    for (let n = 0; n < apps.length; n += 10)
      await Promise.all(
        apps.slice(n, n + 10).map(async (a) => {
          const t = performance.now();
          try {
            bytes.push(await task(a));
            times.push(performance.now() - t);
          } catch {
            errors++;
          }
        }),
      );
    times.sort((a, b) => a - b);
    const pct = (p: number) => times[Math.ceil(p * times.length) - 1];
    console.log({
      name,
      concurrency: 10,
      success: times.length,
      errors,
      median: pct(0.5),
      p95: pct(0.95),
      meanBytes: bytes.reduce((a, b) => a + b, 0) / bytes.length,
    });
    if (errors) process.exitCode = 1;
  }
  await measure("lookup", async (a) => {
    const data = await configuration(a.id, { build: 10 });
    assert.equal(data.store?.id, a.store);
    return Buffer.byteLength(JSON.stringify(data));
  });
  for (const conditional of [false, true])
    await measure(conditional ? "conditional" : "bootstrap", async (a) => {
      const res = await fetch(base + "apps/" + a.id + "/bootstrap?build=10", {
        headers: conditional ? { "If-None-Match": a.tag! } : {},
        redirect: "error",
      });
      assert.equal(res.status, conditional ? 304 : 200);
      const text = await res.text();
      if (!conditional) {
        assert.equal(JSON.parse(text).data.store.id, a.store);
        a.tag = res.headers.get("etag")!;
      }
      return Buffer.byteLength(text);
    });
  const headers = {
    "X-Application-Id": apps[0].id,
    "X-Native-Build": "10",
    "Content-Type": "application/json",
  };
  const auth = await fetch(base + "auth/login", {
    method: "POST",
    headers,
    redirect: "error",
    body: JSON.stringify({
      email: "fulfilment@wl.invalid",
      password: process.env.FIXTURE_PASSWORD,
    }),
  });
  assert.equal(auth.status, 200);
  const authorized = {
    ...headers,
    Authorization: "Bearer " + (await auth.json()).data.accessToken,
  };
  await measure("me", async () => {
    const res = await fetch(base + "auth/me", {
      headers: authorized,
      redirect: "error",
    });
    assert.equal(res.status, 200);
    return (await res.arrayBuffer()).byteLength;
  });
  await fetch(base + "auth/logout", {
    method: "POST",
    headers: authorized,
    redirect: "error",
  });
} finally {
  await pool.end();
}
