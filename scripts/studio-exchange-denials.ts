// Exercise the real eligibility SQL against transaction-local copies only.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { generateKeyPair, SignJWT } from "jose";
import { mock } from "node:test";
import { developmentOnly } from "../lib/commerce/development";
import { pool } from "../lib/db";
import { exchange } from "../lib/builds/runner";
import { sha } from "../lib/builds/manifest";
developmentOnly();
const db = await pool.connect();
try {
  await db.query("BEGIN");
  const {
    rows: [job],
  } = await db.query(
    "SELECT b.id,b.manifest,r.run_id FROM android_builds b JOIN android_runs r ON r.build=b.id WHERE b.status='SUCCEEDED' AND b.dispatch_mode='private' ORDER BY b.created DESC LIMIT 1",
  );
  assert(job, "Run the private exchange first");
  process.env.BUILD_COMMIT = job.manifest.source;
  process.env.BUILD_REF = "wl-07.1";
  await db.query(
    "CREATE TEMP TABLE android_builds ON COMMIT DROP AS SELECT * FROM public.android_builds WHERE id=$1",
    [job.id],
  );
  await db.query("UPDATE android_builds SET status='RUNNING',updated=now()");
  await db.query(`CREATE TEMP TABLE stores ON COMMIT DROP AS SELECT * FROM public.stores WHERE id=(SELECT (manifest->>'storeId')::uuid FROM android_builds);
 CREATE TEMP TABLE mobile_applications ON COMMIT DROP AS SELECT * FROM public.mobile_applications WHERE id=(SELECT app FROM android_builds);
 CREATE TEMP TABLE studio_runner_results ON COMMIT DROP AS SELECT * FROM public.studio_runner_results WITH NO DATA`);
  mock.method(pool, "query", db.query.bind(db));
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const ref = "refs/heads/wl-07.1",
    repository = "macmann/Marketplace",
    shaRef = job.manifest.source;
  async function request(
    exp = "2m",
    build = job.id,
    run = String(job.run_id),
    put = false,
  ) {
    const token = await new SignJWT({
      repository,
      ref,
      sha: shaRef,
      workflow_sha: shaRef,
      event_name: "workflow_dispatch",
      run_attempt: "1",
      run_id: run,
      workflow_ref:
        repository + "/.github/workflows/android-white-label-build.yml@" + ref,
    })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuedAt()
      .setExpirationTime(exp)
      .setIssuer("https://token.actions.githubusercontent.com")
      .setAudience("zaysine-build-" + job.id)
      .sign(privateKey);
    return exchange(
      new Request("https://exchange.invalid/api/studio/runner", {
        headers: {
          "x-build": build,
          authorization: "Bearer " + token,
          "x-checksum": sha(Buffer.from("test")),
          "content-length": "4",
        },
        ...(put ? { method: "PUT", body: "test" } : {}),
      }),
      async () => publicKey,
    );
  }
  assert.equal((await request()).status, 200);
  await assert.rejects(request("-1m"), { code: "ERR_JWT_EXPIRED" });
  await assert.rejects(request(undefined, randomUUID()));
  assert.equal((await request(undefined, undefined, "12345")).status, 409);
  for (const sql of [
    "UPDATE android_builds SET status='CANCELLED'",
    "UPDATE android_builds SET updated=now()-interval '31 minutes'",
    "UPDATE android_builds SET provider='local'",
    "UPDATE stores SET status='SUSPENDED'",
    "UPDATE mobile_applications SET maintenance=true",
    "UPDATE stores SET brand_revision=brand_revision+1",
  ]) {
    await db.query("SAVEPOINT scenario");
    await db.query(sql);
    assert.equal((await request()).status, 409);
    await db.query("ROLLBACK TO scenario");
  }
  for (const sql of [
    "UPDATE android_builds SET asset=NULL",
    "UPDATE android_builds SET asset=splash",
    "UPDATE android_builds SET splash=CASE WHEN splash IS NULL THEN asset ELSE NULL END",
    "UPDATE android_builds SET digest='bad'",
  ]) {
    await db.query("SAVEPOINT scenario");
    await db.query(sql);
    await assert.rejects(request());
    await db.query("ROLLBACK TO scenario");
  }
  await db.query("ALTER TABLE studio_runner_results ADD PRIMARY KEY(build)");
  const send = () => request(undefined, undefined, undefined, true);
  assert.equal((await send()).status, 204);
  assert.equal((await send()).status, 409);
  await db.query("DROP TABLE pg_temp.studio_runner_results");
  await db.query(
    "CREATE TEMP TABLE studio_runner_results(build uuid PRIMARY KEY,archive bytea CHECK(false),digest text) ON COMMIT DROP",
  );
  await assert.rejects(request(undefined, undefined, undefined, true), {
    code: "23514",
  });
  console.log("Private exchange positive control and 15 denial checks passed");
} finally {
  mock.restoreAll();
  await db.query("ROLLBACK");
  db.release();
  await pool.end();
}
