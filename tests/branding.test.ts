import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { inspectSource, renderBrand } from "../lib/studio/artwork";
import { initialTransform, transform, roles } from "../lib/studio/design";
import { signing, verifySigner } from "../lib/builds/signing";
import { validate, decision, sha } from "../lib/builds/manifest";
import fixture from "./fixtures/android/example.json";
const example = validate(fixture, fixture.source);
for (const [width, height] of [
  [640, 128],
  [86, 86],
  [100, 480],
]) {
  test("Non-destructive fit and rotation " + width + "×" + height, async () => {
    const src = await sharp({
        create: { width, height, channels: 4, background: "#ff3355" },
      })
        .png()
        .toBuffer(),
      digest = sha(src);
    const result = await renderBrand(src, initialTransform);
    assert.equal(sha(src), digest);
    const rotated = await renderBrand(src, {
      ...initialTransform,
      rotation: 1,
    });
    for (const role of roles) {
      const { width: w, height: h } = await sharp(result[role]).metadata();
      assert.equal(w, h);
      assert.ok(w <= 512);
    }
    const extent = async (buf: Buffer) => {
      const { info } = await sharp(buf)
        .extractChannel("alpha")
        .threshold(128)
        .trim()
        .png()
        .toBuffer({ resolveWithObject: true });
      return info.width / info.height;
    };
    assert.ok(
      Math.abs((await extent(result.logo)) / (width / height) - 1) < 0.05,
    );
    assert.ok(
      Math.abs((await extent(rotated.logo)) / (height / width) - 1) < 0.05,
    );
    assert.equal(
      sha(result.launcher),
      sha((await renderBrand(src, initialTransform)).launcher),
    );
  });
}
test("Empty frame, invalid edits and invisible sources are rejected", async () => {
  const input = await sharp({
    create: { width: 256, height: 256, channels: 4, background: "#fff" },
  })
    .png()
    .toBuffer();
  await assert.rejects(renderBrand(input, { ...initialTransform, x: 2 }));
  const blank = await sharp({
    create: { width: 256, height: 256, channels: 4, background: "#0000" },
  })
    .png()
    .toBuffer();
  await assert.rejects(inspectSource(blank));
  for (const patch of [
    { zoom: 8 },
    { rotation: 5 },
    { x: Infinity },
    { padding: -2 },
    { background: "url(file)" },
    { version: 2 },
  ])
    assert(!transform.safeParse({ ...initialTransform, ...patch }).success);
});
test("Transparent foreground, safe padding and background selection", async () => {
  const input = await sharp({
    create: { width: 256, height: 256, channels: 4, background: "#ff0000" },
  })
    .png()
    .toBuffer();
  const e = { ...initialTransform, padding: 25 };
  const transparent = await renderBrand(input, e);
  const solid = await renderBrand(input, { ...e, background: "#ffffff" });
  const pixels = async (buf: Buffer) =>
    sharp(buf).ensureAlpha().raw().toBuffer();
  assert.equal((await pixels(transparent.favicon))[3], 0);
  assert.equal((await pixels(solid.favicon))[3], 255);
  assert.equal(
    (await pixels(transparent.favicon))[(32 * 64 + 32) * 4 + 3],
    255,
  );
  assert.equal((await inspectSource(input)).swatches[0], "#ff0000");
});
test("Protected development signing fails closed for release and wrong identities", async () => {
  const env = {
    NODE_ENV: "test" as const,
    BUILD_SIGNING_PROFILE: "PERSISTENT_DEVELOPMENT",
    BUILD_CERTIFICATE: "a".repeat(64),
  };
  assert.equal(signing(env)?.certificate, env.BUILD_CERTIFICATE);
  for (const profile of [
    "DIRECT_DISTRIBUTION_RELEASE",
    "PLAY_UPLOAD",
    "PLAY_APP_SIGNING_REFERENCE",
    "invalid",
  ])
    assert.throws(() => signing({ ...env, BUILD_SIGNING_PROFILE: profile }));
  assert.throws(() => signing({ ...env, BUILD_CERTIFICATE: "" }));
  const signed = { ...example, signing: signing(env) };
  await assert.rejects(verifySigner(signed));
  assert.equal(decision(signed, example).action, "REBUILD_REQUIRED");
  assert.equal(
    decision({ ...signed, revision: signed.revision + 1 }, signed).action,
    "PUBLISH_CONFIGURATION",
  );
  assert.equal(
    decision({ ...signed, splash: "e".repeat(64) }, signed).action,
    "REBUILD_REQUIRED",
  );
});
