import { issues } from "../lib/platform-checks";
import { pool } from "../lib/db";
import { diagnostics } from "../lib/readiness";
import { operationalHealth } from "../lib/operations";
const failures = issues();
try {
  if (!process.argv.includes("--config-only")) {
    const h = await operationalHealth();
    const { s, redis, policy, artifact, studio } = await diagnostics();
    if (!redis) failures.push("Redis unavailable");
    if (!h.worker) failures.push("Maintenance worker stale");
    if (!s.backup || Date.now() - s.backup > 93600000)
      failures.push("Backup missing or stale");
    if (
      process.env.STUDIO_HOSTED === "true" &&
      (!studio || !s.android || Date.now() - s.android > 120000)
    )
      failures.push("Studio or worker unavailable");
    if (artifact === false || Number(s.overdue) > 0)
      failures.push("Artifact read or cleanup");
    if (s.queued >= (policy[0]?.backlog_limit ?? 10))
      failures.push("Build queue threshold");
    if (h.failedImages || h.failedProcessing || h.failedPush)
      failures.push("Maintenance failures");
  }
} catch {
  failures.push("Database or schema unavailable");
} finally {
  await pool.end();
}
if (process.argv.includes("--simulate-alert")) failures.push("Synthetic alert");
console.log(
  JSON.stringify({
    event: "preflight",
    time: new Date().toISOString(),
    failures,
  }),
);
if (failures.length) process.exitCode = 1;
