import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import example from "./fixtures/android/example.json";
import { validate, decision, generate, sha } from "../lib/builds/manifest";
import { storage } from "../lib/builds/storage";
import { matches } from "../lib/builds/provider";
const m = validate(example, example.source);
test("manifest rejects unsupported or executable input", () => {
  for (const patch of [
    { schemaVersion: 2 },
    { appId: undefined },
    { domain: "other.zaysine.online" },
    { package: "online.zaysine.shops.other" },
    { installation: m.package },
    { template: "invalid" },
    { versionCode: 0 },
    { profile: "RELEASE" },
    { outputs: ["IPA"] },
    { outputs: ["APK", "APK"] },
    { primary: "#abc" },
    { icon: "bad" },
    { script: "pwd" },
    { name: "<tag>" },
    { source: "a".repeat(40) },
  ])
    assert.throws(() => validate({ ...m, ...patch }, m.source));
});
test("identity review precedes native changes, compatible changes stay live", () => {
  assert.equal(decision(m, m).action, "NO_CHANGE");
  for (const patch of [
    { primary: "#ffccbb" },
    { template: "catalog.v1" as const },
    { locale: "en" as const },
  ])
    assert.equal(
      decision({ ...m, ...patch }, m).action,
      "PUBLISH_CONFIGURATION",
    );
  assert.equal(
    decision({ ...m, icon: "a".repeat(64) }, m).action,
    "REBUILD_REQUIRED",
  );
  assert.equal(
    decision({ ...m, package: m.package + "x" }, m).action,
    "IDENTITY_CHANGE_REQUIRES_REVIEW",
  );
});
test("mixed language names and transparent marks in independent generated variants", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "icons-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const [i, slug] of ["goldenrose", "novatech", "orchid"].entries()) {
    const data = await sharp({
      create: {
        width: 120 + i * 100,
        height: 220,
        channels: 4,
        background: "#abcd",
      },
    })
      .png()
      .toBuffer();
    const pkg = "online.zaysine.shops." + slug;
    const next = {
      ...m,
      slug,
      package: pkg,
      domain: slug + ".zaysine.online",
      installation: pkg + ".preview",
      appId: randomUUID(),
      storeId: randomUUID(),
      icon: sha(data),
      name: "Mya's & မြန်မာ",
    };
    const dest = join(dir, slug);
    await assert.rejects(generate(next, m.source, Buffer.from("bad"), dest));
    await generate(next, m.source, data, dest);
    assert.match(
      await readFile(dest + "/res/values/app.xml", "utf8"),
      /Mya's &amp; မြန်မာ/,
    );
    const path = dest + "/res/drawable-xxxhdpi/mark.png";
    const hash = sha(await readFile(path));
    await generate(next, m.source, data, dest);
    assert.equal(sha(await readFile(path)), hash);
    assert.equal((await sharp(path).metadata()).width, 432);
    assert.deepEqual(
      JSON.parse(await readFile(dest + "/manifest.json", "utf8")),
      next,
    );
  }
});
test("private storage rejects traversal and replacement", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "artifacts-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const previous = process.env.BUILD_DIRECTORY;
  process.env.BUILD_DIRECTORY = root;
  const store = storage("local");
  if (previous) process.env.BUILD_DIRECTORY = previous;
  else delete process.env.BUILD_DIRECTORY;
  const bytes = Buffer.from("fixture");
  await assert.rejects(store.put("../test.apk", bytes));
  await store.put("a/b.apk", bytes);
  await assert.rejects(store.put("a/b.apk", bytes));
  assert.deepEqual(await store.get("a/b.apk"), bytes);
  await store.remove("a/b.apk");
  await assert.rejects(store.get("a/b.apk"));
});
test("run lookup binds repository, workflow, request and revision", () => {
  const r = {
    repository: { full_name: "macmann/Marketplace" },
    id: 1,
    path: ".github/workflows/android-white-label-build.yml",
    display_title: "android-" + m.buildId,
    event: "workflow_dispatch",
    head_sha: m.source,
    status: "completed",
    conclusion: "success",
  };
  assert(matches(r, m));
  for (const patch of [
    { repository: { full_name: "fake" } },
    { path: "other" },
    { display_title: "other" },
    { event: "push" },
    { head_sha: "changed" },
  ])
    assert(!matches({ ...r, ...patch }, m));
});
import { createHmac } from "node:crypto";
import { notification } from "../lib/builds/webhook";
test("webhook authentication and request correlation reject edited bodies", () => {
  const body = Buffer.from(
    JSON.stringify({
      repository: { full_name: "macmann/Marketplace" },
      workflow_run: {
        id: 123,
        path: ".github/workflows/android-white-label-build.yml",
        event: "workflow_dispatch",
        display_title: "android-" + m.buildId,
        head_sha: m.source,
        status: "completed",
      },
    }),
  );
  const secret = randomUUID();
  const signature =
    "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
  assert.deepEqual(notification(body, signature, secret), {
    id: 123,
    build: m.buildId,
    source: m.source,
    progress: 3,
  });
  assert.throws(() =>
    notification(Buffer.concat([body, Buffer.from(" ")]), signature, secret),
  );
  assert.throws(() => notification(body, "", secret));
});
test("staging manifests bind the protected preview to its staging tenant", () => {
  const stage = {
    ...m,
    origin: "https://staging.zaysine.online",
    domain: m.slug + ".staging.zaysine.online",
    signing: { profile: "MERCHANT_PREVIEW", certificate: "a".repeat(64) },
  };
  assert.equal(validate(stage, m.source).domain, stage.domain);
  for (const patch of [
    { origin: "https://zaysine.online" },
    { domain: m.domain },
    { origin: "http://staging.zaysine.online" },
    { origin: "https://staging.zaysine.online.invalid" },
    { signing: undefined },
  ])
    assert.throws(() => validate({ ...stage, ...patch }, m.source));
});
