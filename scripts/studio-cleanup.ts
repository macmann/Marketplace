// Sweep only abandoned uploads and renditions. Retain all project history,
// including archived demos. Builds and releases own immutable input bytes.
import { developmentOnly } from "../lib/commerce/development";
import { pool } from "../lib/db";
developmentOnly();
const write = process.argv.includes("--apply");
const db = await pool.connect();
try {
  await db.query("BEGIN");
  // Match Studio's project lock before inspecting references. Skip editors.
  const locked = (
    await db.query(
      "SELECT id FROM studio_projects ORDER BY id FOR UPDATE SKIP LOCKED",
    )
  ).rows.map((r) => r.id);
  const sql = `WITH designs AS (
 SELECT id project,design d FROM studio_projects UNION ALL SELECT id,published FROM studio_projects
 UNION ALL SELECT project,design FROM studio_history UNION ALL SELECT project,design FROM studio_shares),
 used AS (SELECT project,(d->>k)::uuid asset FROM designs CROSS JOIN unnest(ARRAY['master','logo','launcher','splash','header','favicon']) k WHERE d->>k IS NOT NULL),
 protected AS (SELECT * FROM used UNION SELECT r.project,r.source FROM studio_renditions r JOIN used u ON u.project=r.project AND u.asset=r.asset),
 abandoned AS (SELECT id FROM studio_assets a WHERE a.project=ANY($1::uuid[]) AND a.created<now()-interval '30 days'
 AND NOT EXISTS(SELECT FROM protected u WHERE u.project=a.project AND u.asset=a.id))
 `;
  const result = await db.query(
    sql +
      (write
        ? "DELETE FROM studio_assets WHERE id IN (SELECT id FROM abandoned)"
        : "SELECT id FROM abandoned"),
    [locked],
  );
  await db.query("COMMIT");
  console.log(write ? "Removed" : "Eligible", result.rowCount);
} catch (error) {
  await db.query("ROLLBACK");
  throw error;
} finally {
  db.release();
  await pool.end();
}
