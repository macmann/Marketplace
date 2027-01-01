import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { pool, query } from "../lib/db";
import { developmentOnly } from "../lib/commerce/development";
import { operateBuild } from "../lib/builds/service";
import { download } from "../lib/builds/storage";
import { sha, validate } from "../lib/builds/manifest";
import { operate } from "../lib/mobile/operator";
import { configuration } from "../lib/mobile/configuration";

developmentOnly();
try {
  const [user] = await query(
    "SELECT id FROM users WHERE email='ordinary@wl.invalid'",
  );
  const builds = await query(
    "SELECT id,actor,manifest FROM android_builds WHERE status='SUCCEEDED' AND manifest->>'slug' IN ('goldenrose','novatech') ORDER BY version DESC",
  );
  assert(builds.length >= 3);
  const seen = new Set<string>();
  for (const b of builds) {
    const m = validate(b.manifest, b.manifest.source);
    const live = await configuration(m.appId, { build: m.versionCode });
    assert.equal(live.store?.id, m.storeId);
    assert.equal(live.application.identifier, m.package);
    const events = await query(
      "SELECT status FROM android_events WHERE build=$1 ORDER BY seq",
      [b.id],
    );
    assert.deepEqual(
      events.map((e) => e.status),
      ["QUEUED", "RUNNING", "VERIFYING", "UPLOADING", "SUCCEEDED"],
    );
    await assert.rejects(
      operateBuild(user.id, { action: "inspect", id: b.id }),
    );
    await assert.rejects(operateBuild(b.actor, { action: "cancel", id: b.id }));
    const artifacts = await query(
      "SELECT * FROM android_artifacts WHERE build=$1",
      [b.id],
    );
    assert.equal(artifacts.length, m.outputs.length);
    for (const a of artifacts) {
      await assert.rejects(download(user.id, a.id));
      const result = await download(b.actor, a.id);
      assert.equal(sha(result.bytes), a.digest);
      assert.equal(result.bytes.length, a.bytes);
      console.log(a.backend, a.filename, a.bytes, a.digest);
      seen.add(a.certificate);
    }
  }
  assert.equal(seen.size, 1);
  const golden = builds.filter((b) => b.manifest.slug === "goldenrose");
  const [latest, prior] = golden;
  assert.equal(prior.manifest.appId, latest.manifest.appId);
  assert.notEqual(prior.manifest.icon, latest.manifest.icon);
  assert(prior.manifest.versionCode < latest.manifest.versionCode);
  const { actor, manifest: m } = latest;
  const spec = {
    app: m.appId,
    secondary: m.secondary,
    outputs: ["APK"],
    versionName: m.versionName,
  };
  const preview = async (secondary: string) => {
    const p = await operateBuild(actor, { action: "plan", ...spec, secondary });
    assert("action" in p && p.action === "PUBLISH_CONFIGURATION");
  };
  await preview("#112233");
  for (const template of ["catalog.v1", "boutique.v1"]) {
    const draft = await operate(actor, {
      action: "draft",
      id: m.appId,
      template,
    });
    assert("revision" in draft);
    await operate(actor, {
      action: "publish",
      id: m.appId,
      revision: draft.revision,
    });
    await preview(m.secondary);
    const updated = await configuration(m.appId, {
      build: prior.manifest.versionCode,
    });
    assert.equal(updated.layout.templateId, template.split(".")[0]);
  }
  const command = { action: "request", ...spec, key: randomUUID() };
  const [first, again] = await Promise.all([
    operateBuild(actor, command),
    operateBuild(actor, command),
  ]);
  assert.deepEqual(first, again);
  assert("id" in first);
  await assert.rejects(operateBuild(actor, { ...command, key: randomUUID() }));
  await operateBuild(actor, { action: "cancel", id: first.id });
  const failed = await operateBuild(actor, { ...command, key: randomUUID() });
  assert("id" in failed);
  await query("UPDATE android_builds SET status='RUNNING' WHERE id=$1", [
    failed.id,
  ]);
  await query("UPDATE android_builds SET status='FAILED' WHERE id=$1", [
    failed.id,
  ]);
  const retry = { action: "retry", id: failed.id, key: failed.id };
  const [one, two] = await Promise.all([
    operateBuild(actor, retry),
    operateBuild(actor, retry),
  ]);
  assert.deepEqual(one, two);
  assert("id" in one);
  const [versions] = await query(
    "select a.version old_version,b.version new_version from android_builds a,android_builds b where a.id=$1 and b.id=$2",
    [failed.id, one.id],
  );
  assert.equal(versions.new_version, versions.old_version + 1);
  await operateBuild(actor, { action: "cancel", id: one.id });
  await assert.rejects(
    operateBuild(actor, { ...retry, key: randomUUID() }),
    /superseded/,
  );
  await assert.rejects(
    operateBuild(actor, { ...retry, id: latest.id }),
    /retryable/,
  );
  console.log(
    "Passed concurrent retry, monotonic version and stale retry rejection",
  );
  console.log(
    "Passed download, binding, update, runtime publication, concurrency and cancellation checks",
  );
} finally {
  await pool.end();
}
