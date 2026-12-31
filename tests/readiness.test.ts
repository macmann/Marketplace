import { test } from "node:test";
import assert from "node:assert/strict";
import { registered, studioEnvironment } from "../lib/builds/environment";
import { validate } from "../lib/builds/manifest";
import example from "./fixtures/android/example.json";
const app = example.appId,
  pkg = example.package;
const p = {
  app,
  package: pkg,
  profile: "MERCHANT_PREVIEW",
  state: "ACTIVE",
  certificate: "a".repeat(64),
  expires: "2099-01-01T00:00:00Z",
};
test("Preview references require a unique live application, purpose, package and fingerprint", () => {
  const check = (...args: unknown[]) =>
    registered(app, pkg, "MERCHANT_PREVIEW", JSON.stringify(args));
  assert.equal(check(p).certificate, p.certificate);
  assert.throws(() => check());
  assert.throws(() => check(p, p));
  assert.throws(() => check(p, { ...p, profile: "PLAY_UPLOAD" }));
  for (const field of [
    { app: crypto.randomUUID() },
    { package: pkg + ".other" },
    { state: "RETIRED" },
    { state: "REVOKED" },
    { expires: "2020-01-01T00:00:00Z" },
    { profile: "PLAY_APP_SIGNING_REFERENCE" },
  ])
    assert.throws(() => check({ ...p, ...field }));
});
test("Hosted manifests cannot use development endpoints, unsigned fallback or release channels", () => {
  const m = {
    ...example,
    origin: "https://zaysine.online",
    signing: { profile: p.profile, certificate: p.certificate },
  };
  assert.equal(validate(m, m.source).origin, m.origin);
  for (const change of [
    { origin: "http://localhost:3030" },
    { signing: undefined },
    { channel: "PLAY" },
    { installation: pkg },
    { package: pkg + ".other" },
    { profile: "RELEASE" },
  ])
    assert.throws(() => validate({ ...m, ...change }, m.source));
});
test("Hosted configuration fails closed without an approved engine", () => {
  const old = process.env;
  try {
    process.env = { ...old, STUDIO_HOSTED: "true", BUILD_REF: "other" };
    assert.throws(() => studioEnvironment());
  } finally {
    process.env = old;
  }
});
import { issues } from "../lib/platform-checks";
test("Production diagnostics reject unsafe combinations without returning credentials", () => {
  const valid = {
    NODE_ENV: "production",
    APP_URL: "https://zaysine.online",
    REDIS_URL: "redis://redis:6379",
    DATABASE_URL: "postgres://postgres/db",
    COOKIE_SECURE: "true",
  };
  assert.deepEqual(issues(valid), []);
  const found = issues({
    ...valid,
    MOBILE_API_ENABLED: "true",
    MOBILE_API_ORIGIN: "https://localhost",
    MARKETPLACE_CHECKOUT_ENABLED: "true",
    PRODUCT_IMPORTS_ENABLED: "true",
    IMPORT_SECRET_KEY: "private",
    S3_BUCKET: "bucket",
    BUILD_BUCKET: "bucket",
    BUILD_STORAGE: "s3",
  });
  for (const name of [
    "MOBILE_API_ORIGIN",
    "MARKETPLACE_CHECKOUT_ENABLED",
    "IMPORT_SECRET_KEY",
    "BUILD_BUCKET",
    "S3",
  ])
    assert(found.some((s) => s.includes(name)));
  assert(!found.join().includes("private"));
});
