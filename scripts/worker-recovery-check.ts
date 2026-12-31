import { developmentOnly } from "../lib/commerce/development";
import assert from "node:assert/strict";
import { pool, query } from "../lib/db";
import { operateBuild } from "../lib/builds/service";
import { randomUUID } from "node:crypto";
developmentOnly();
Object.assign(process.env, {
  BUILD_PROVIDER: "github",
  BUILD_REF: "wl-07.1",
  BUILD_GITHUB_TOKEN: "isolated-test",
});
assert.equal(
  (
    await query(
      "select 1 from android_builds where status in ('QUEUED','RUNNING','CANCEL_REQUESTED')",
    )
  ).length,
  0,
);
const [b] = await query(
  "select * from android_builds where status='SUCCEEDED' and manifest->>'slug'='novatech' order by version desc limit 1",
);
const created = await operateBuild(b.actor, {
  action: "request",
  app: b.app,
  versionName: "1.0.2",
  secondary: b.manifest.secondary,
  outputs: ["APK"],
  key: randomUUID(),
});
assert("id" in created);
const id = created.id,
  run = Date.now();
await query("UPDATE android_builds SET status='RUNNING' WHERE id=$1", [id]);
await query(
  "INSERT INTO studio_leases(build,lease,leased_until) VALUES($1,gen_random_uuid(),now()-interval '1 minute')",
  [id],
);
await query("INSERT INTO android_runs(build,run_id) VALUES($1,$2)", [id, run]);
let polls = 0,
  unexpected = 0;
global.fetch = async (url, init) => {
  if (!String(url).endsWith("/actions/runs/" + run) || init?.method !== "GET")
    unexpected++;
  polls++;
  return Response.json({
    id: run,
    head_sha: process.env.BUILD_COMMIT,
    display_title: "android-" + id,
    repository: { full_name: "macmann/Marketplace" },
    path: ".github/workflows/android-white-label-build.yml",
    event: "workflow_dispatch",
    status: "completed",
    conclusion: "success",
  });
};
const verify = await pool.connect();
const end = pool.end.bind(pool);
Object.defineProperty(pool, "end", { value: async () => {} });
try {
  process.argv.push("--once");
  await import("./android-worker");
  assert.equal(process.exitCode, 1);
  assert.equal(polls, 2);
  assert.equal(unexpected, 0);
  const [row] = (
    await verify.query(
      "SELECT status,failure,attempts FROM android_builds b JOIN studio_leases l ON l.build=b.id WHERE b.id=$1",
      [id],
    )
  ).rows;
  assert.deepEqual(row, { status: "FAILED", failure: "COMPILE", attempts: 2 });
  assert.equal(
    (await query("SELECT 1 FROM android_artifacts WHERE build=$1", [id]))
      .length,
    0,
  );
  process.exitCode = 0;
  console.log(
    "Recovered lease, no redispatch, missing private result failed closed",
  );
} finally {
  verify.release();
  await end();
}
