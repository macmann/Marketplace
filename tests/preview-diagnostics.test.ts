import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, chmod, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  BuildFailure,
  diagnostic,
  gradleFailure,
  step,
} from "../lib/builds/diagnostics";
import { verifySigner } from "../lib/builds/signing";
import { validate } from "../lib/builds/manifest";
import example from "./fixtures/android/example.json";

test("Subprocess, network and validation failures disclose only approved codes", async () => {
  const leak = "Authorization: Bearer private-sentinel\n::warning::sensitive";
  assert.equal(
    diagnostic(Error(leak)),
    "Android build stage=runner code=RUNNER_FAILED",
  );
  for (const [line, code] of [
    ["A problem occurred configuring project ':app'", "GRADLE_CONFIG"],
    [
      "Execution failed for task ':app:compileCustomDebugKotlin'.",
      "GRADLE_COMPILE",
    ],
    ["> Task :app:packageCustomDebug FAILED", "APK_SIGN"],
    ["Execution failed for task ':app:signCustomDebugBundle'.", "AAB_SIGN"],
  ]) {
    const result = diagnostic(
      gradleFailure({ stderr: line + "\n" + leak, stdout: leak }),
    );
    assert(result.endsWith("code=" + code));
    assert(!result.includes("sentinel"));
  }
  assert.equal(gradleFailure({ killed: true }).code, "GRADLE_TIMEOUT");
  for (const code of [
    "MANIFEST_FETCH",
    "RESOURCES_FAILED",
    "ARTIFACT_INVALID",
    "PRIVATE_TRANSFER",
    "PACKAGE_FAILED",
    "NETWORK_FAILED",
    "HTTP_REJECTED",
    "INTEGRITY_REJECTED",
  ] as const) {
    await assert.rejects(
      step(code, () => {
        throw new Error(leak);
      }),
      (e) =>
        e instanceof BuildFailure &&
        e.code === code &&
        !diagnostic(e).includes("sentinel") &&
        !e.cause,
    );
  }
});
test("Signing preflight rejects shared files and symlinks before running Java", async () => {
  const temp = await mkdtemp(join(tmpdir(), "preview-permissions-"));
  const store = join(temp, "signer.p12"),
    password = join(temp, "password");
  const saved = process.env;
  const signing = { profile: "MERCHANT_PREVIEW", certificate: "0".repeat(64) };
  try {
    process.env = {
      ...saved,
      BUILD_SIGNING_PROFILE: signing.profile,
      BUILD_CERTIFICATE: signing.certificate,
      BUILD_KEYSTORE: store,
      BUILD_PASSWORD_FILE: password,
      BUILD_KEY_ALIAS: "goldenrose-preview",
    };
    const manifest = validate({ ...example, signing }, example.source);
    await writeFile(password, "fake", { mode: 0o600 });
    await writeFile(store, "fake");
    await chmod(store, 0o644);
    await assert.rejects(verifySigner(manifest), { code: "FILE_ACCESS" });
    await rm(store);
    await symlink(password, store);
    await assert.rejects(verifySigner(manifest), { code: "FILE_ACCESS" });
  } finally {
    process.env = saved;
    await rm(temp, { recursive: true, force: true });
  }
});
