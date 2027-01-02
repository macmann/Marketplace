import { advance } from "../lib/factory/worker";
import { signPreview } from "../lib/factory/vault";
import { resolveSigner } from "../lib/factory/registry";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { query, pool } from "../lib/db";
import { studioEnvironment, hosted } from "../lib/builds/environment";
import { transaction } from "../lib/commerce/stores";
import { identity } from "../lib/commerce/applications";
import { liveStore } from "../lib/mobile/configuration";
import { validate, sha } from "../lib/builds/manifest";
import { provider } from "../lib/builds/provider";
import { run } from "../lib/builds/compiler";
import { storage, cleanup, retention } from "../lib/builds/storage";

async function claim() {
  return transaction("worker", async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(742906)");
    await db.query(`UPDATE android_builds SET status=CASE WHEN status='CANCEL_REQUESTED' THEN 'CANCELLED' ELSE 'FAILED' END,failure='TIMEOUT'
 WHERE status IN ('RUNNING','VERIFYING','UPLOADING','CANCEL_REQUESTED') AND updated<now()-interval '30 minutes'`);
    const limit = Number(process.env.BUILD_CONCURRENCY ?? 2);
    if (!Number.isInteger(limit) || limit < 1 || limit > 8)
      throw Error("Invalid concurrency");
    await db.query(
      "DELETE FROM studio_runner_results WHERE created<now()-interval '1 hour'",
    );
    const recovered = (
      await db.query(`UPDATE studio_leases l SET lease=gen_random_uuid(),attempts=attempts+1,leased_until=now()+interval '60 seconds'
     FROM android_builds b WHERE b.id=l.build AND l.build=(SELECT x.build FROM studio_leases x JOIN android_builds j ON j.id=x.build
     WHERE j.status IN ('RUNNING','CANCEL_REQUESTED') AND j.provider='github' AND x.leased_until<now() AND x.attempts<4 ORDER BY x.leased_until LIMIT 1)
     RETURNING b.*,l.lease`)
    ).rows[0];
    if (recovered) return { ...recovered, recover: true };
    if (
      (
        await db.query(
          "SELECT pause_builds FROM operations_policy ORDER BY revision DESC LIMIT 1",
        )
      ).rows[0]?.pause_builds
    )
      return;
    const row = (
      await db.query(
        `UPDATE android_builds SET status='RUNNING' WHERE id=(
 SELECT id FROM android_builds WHERE status='QUEUED' AND
 (SELECT count(*) FROM android_builds WHERE status IN ('RUNNING','VERIFYING','UPLOADING','CANCEL_REQUESTED'))<$1
 ORDER BY created LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING *`,
        [limit],
      )
    ).rows[0];
    if (row?.provider === "github")
      row.lease = (
        await db.query(
          "INSERT INTO studio_leases(build,lease,leased_until) VALUES($1,gen_random_uuid(),now()+interval '60 seconds') RETURNING lease",
          [row.id],
        )
      ).rows[0].lease;
    return row;
  });
}
async function processOne() {
  const row = await claim();
  if (!row) return false;
  const dir = await mkdtemp(join(tmpdir(), "android-"));
  const heartbeat = row.lease
    ? setInterval(
        () =>
          query(
            "UPDATE studio_leases SET leased_until=now()+interval '60 seconds' WHERE build=$1 AND lease=$2",
            [row.id, row.lease],
          ).catch(() => {}),
        15000,
      )
    : undefined;
  const started = Date.now();
  let storing = false;
  let stage = "VALIDATION";
  const uploaded: string[] = [];
  try {
    const backend = storage();
    const m = validate(row.manifest, process.env.BUILD_COMMIT!);
    if (
      hosted() !== !!m.origin ||
      (hosted() &&
        (row.provider !== "github" ||
          row.dispatch_mode !== "private" ||
          (await resolveSigner(m.appId, m.package))?.certificate !==
            m.signing?.certificate)) ||
      m.buildId !== row.id ||
      m.appId !== row.app ||
      sha(JSON.stringify(m)) !== row.digest
    )
      throw Error();
    const authorize = () =>
      transaction(row.actor, async (db) => {
        await identity(db, row.actor, true);
        const store = await liveStore(db, m.storeId);
        if (
          (m.signing?.managed &&
            (await resolveSigner(m.appId, m.package, db))?.certificate !==
              m.signing.certificate) ||
          store.slug !== m.slug ||
          store.brand_revision !== m.brandingRevision ||
          !(
            await db.query(
              `SELECT 1 FROM mobile_applications a JOIN mobile_configuration_revisions r ON r.application_id=a.id
 WHERE a.id=$1 AND a.store_id=$2 AND a.identifier=$3 AND a.status='ACTIVE' AND NOT a.maintenance AND r.status='PUBLISHED' AND r.revision=$4`,
              [m.appId, m.storeId, m.package, m.revision],
            )
          ).rowCount
        )
          throw Error("Withdrawn");
      });
    await authorize();
    stage = "COMPILE";
    const expected = await provider(row.provider).build(
      m,
      row.asset,
      dir,
      row.splash,
      row.recover,
    );
    stage = "VERIFY";
    if (
      !(
        await query(
          "UPDATE android_builds SET status='VERIFYING' WHERE id=$1 AND status='RUNNING' AND ($2::uuid IS NULL OR EXISTS (SELECT FROM studio_leases WHERE build=$1 AND lease=$2)) RETURNING id",
          [row.id, row.lease],
        )
      ).length
    )
      throw Error();
    if (m.signing?.managed) {
      if (expected !== m.signing.certificate) throw Error();
      await authorize();
      await signPreview(m, dir);
    }
    const cert = (
      await run("python3", ["scripts/android-verify.py", dir], {
        timeout: 600000,
        env: { ...process.env, BUILD_CERTIFICATE: expected },
      })
    ).stdout.trim();
    if (
      !/^[a-f0-9]{64}$/.test(cert) ||
      (m.signing && cert !== m.signing.certificate) ||
      (
        await query(
          "SELECT 1 FROM android_artifacts a JOIN android_builds b ON b.id=a.build WHERE b.app=$1 AND a.certificate<>$2",
          [m.appId, cert],
        )
      ).length
    )
      throw Error("Signer changed");
    await authorize();
    stage = "UPLOAD";
    await query("UPDATE android_builds SET status='UPLOADING' WHERE id=$1", [
      row.id,
    ]);
    const artifacts: unknown[][] = [];
    for (const kind of m.outputs) {
      const ext = kind.toLowerCase(),
        filename = m.slug + "-preview-" + m.versionCode + "." + ext;
      const key = [
        "android",
        m.storeId,
        m.appId,
        "preview",
        row.id,
        filename,
      ].join("/");
      const bytes = await readFile(
        join(
          dir,
          "build/outputs",
          kind === "APK"
            ? "apk/custom/debug/app-custom-debug.apk"
            : "bundle/customDebug/app-custom-debug.aab",
        ),
      );
      const digest = sha(bytes);
      storing = true;
      await backend.put(key, bytes);
      uploaded.push(key);
      if (
        (await backend.size(key)) !== bytes.length ||
        sha(await backend.get(key)) !== digest
      )
        throw Error("Storage mismatch");
      storing = false;
      artifacts.push([
        row.id,
        kind,
        filename,
        backend.backend,
        key,
        bytes.length,
        digest,
        cert,
        retention(kind),
      ]);
    }
    await authorize();
    await transaction(row.actor, async (db) => {
      if (
        !(
          await db.query(
            "SELECT 1 FROM android_builds WHERE id=$1 AND status='UPLOADING' AND ($2::uuid IS NULL OR EXISTS (SELECT FROM studio_leases WHERE build=$1 AND lease=$2 AND leased_until>now())) FOR UPDATE",
            [row.id, row.lease],
          )
        ).rowCount
      )
        throw Error("Lost lease");
      for (const values of artifacts)
        await db.query(
          "INSERT INTO android_artifacts(build,kind,filename,backend,object_key,bytes,digest,certificate,expires) VALUES($1,$2,$3,$4,$5,$6,$7,$8,now()+$9*interval '1 day')",
          values,
        );
      await db.query(
        "UPDATE android_builds SET status='SUCCEEDED' WHERE id=$1",
        [row.id],
      );
    });
    console.log(row.id, "SUCCEEDED");
  } catch (error) {
    const failed = await query(
      `UPDATE android_builds SET status=CASE WHEN status='CANCEL_REQUESTED' THEN 'CANCELLED' ELSE 'FAILED' END,failure=$2 WHERE id=$1 AND ($3::uuid IS NULL OR EXISTS (SELECT FROM studio_leases WHERE build=$1 AND lease=$3)) AND status IN ('RUNNING','VERIFYING','UPLOADING','CANCEL_REQUESTED') RETURNING id`,
      [row.id, stage, row.lease],
    );
    if (failed.length)
      await Promise.allSettled(uploaded.map((k) => storage().remove(k)));
    console.error(
      JSON.stringify({
        event: "studio.worker",
        build: row.id,
        stage,
        code: storing ? "STORAGE_FAILURE" : stage + "_FAILED",
        durationMs: Date.now() - started,
      }),
    );
    if (process.argv.includes("--once")) process.exitCode = 1;
  } finally {
    clearInterval(heartbeat);
    await query(
      "DELETE FROM studio_runner_results WHERE build=$1 AND EXISTS (SELECT FROM android_builds WHERE id=$1 AND status IN ('SUCCEEDED','FAILED','CANCELLED'))",
      [row.id],
    );
    await rm(dir, { recursive: true, force: true });
  }
  return true;
}
studioEnvironment();
let drain = false;
process.once("SIGTERM", () => {
  drain = true;
});
const beat = () =>
  query(
    "INSERT INTO service_heartbeats(name,last_seen) VALUES('android',now()) ON CONFLICT(name) DO UPDATE SET last_seen=now()",
  );
const pulse = setInterval(
  () => beat().catch(() => console.error("android heartbeat unavailable")),
  30000,
);
try {
  if (process.argv.includes("--dry-run")) {
    console.log({
      eligible: await cleanup(true),
      usage: await query(
        "SELECT backend,count(*),sum(bytes) FROM android_artifacts WHERE deleted IS NULL GROUP BY backend",
      ),
    });
  } else
    do {
      await beat();
      await cleanup();
      if (process.env.FACTORY_ENABLED === "true")
        for (let n = 0; n < 4; n++)
          if (
            !(await advance().catch(() =>
              console.error("Factory checkpoint failed"),
            ))
          )
            break;
      if (!(await processOne()) && !process.argv.includes("--once"))
        await delay(5000);
    } while (!drain && !process.argv.includes("--once"));
} finally {
  clearInterval(pulse);
  await pool.end();
}
