import { developmentOnly } from "../lib/commerce/development";
import { GET } from "../app/.well-known/assetlinks.json/route";
import { available } from "../lib/commerce/applications";
import { resolve } from "../lib/commerce/stores";
import { pool, query } from "../lib/db";
import { release } from "../lib/readiness";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
developmentOnly();
try {
  assert.equal(await available("goldenrose", randomUUID()), false);
  await assert.rejects(available("admin", randomUUID()));
  assert(await resolve("GOLDENROSE.localhost:3030"));
  assert.equal(await resolve("paused.localhost"), null);
  assert.equal(await resolve("unknown.localhost"), null);
  const [app] = await query(
    "select * from mobile_applications where identifier='online.zaysine.merchant' and platform='ANDROID'",
  );
  const [customer] = await query(
    "select id from mobile_applications where identifier='online.zaysine.shops.goldenrose' and platform='ANDROID'",
  );
  const report = await release(customer.id);
  assert.equal(report?.releaseReady, false);
  assert.equal(await release(app.id), undefined);
  const req = (host = "zaysine.online") =>
    GET(
      new Request("https://zaysine.online/.well-known/assetlinks.json", {
        headers: { host },
      }),
    );
  process.env.PLATFORM_ROOT_DOMAIN = "zaysine.online";
  process.env.MERCHANT_APP_LINKS = "true";
  const pin = {
    profile: "PLAY_UPLOAD",
    app: app.id,
    package: app.identifier,
    state: "ACTIVE",
    expires: "2099-01-01T00:00:00Z",
    certificate: "b".repeat(64),
  };
  process.env.ANDROID_SIGNERS = JSON.stringify([pin]);
  assert.equal((await req()).status, 404);
  process.env.ANDROID_SIGNERS = JSON.stringify([
    { ...pin, profile: "PLAY_APP_SIGNING_REFERENCE" },
  ]);
  assert.equal((await req("unknown.zaysine.online")).status, 404);
  const [statement] = await (await req()).json();
  assert.deepEqual(statement.target.sha256_cert_fingerprints, [
    Array(32).fill("BB").join(":"),
  ]);
  console.log("Domain, app link and submission report controls passed");
} finally {
  await pool.end();
}
