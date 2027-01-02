// Disposable CI only. No real network, OIDC token, signing material or controller.
import assert from "node:assert/strict";
import {
  readFile,
  mkdtemp,
  writeFile,
  rm,
  readdir,
  chmod,
} from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomBytes } from "node:crypto";
import { sha } from "../lib/builds/manifest";
import example from "../tests/fixtures/android/example.json";
const exec = promisify(execFile);
const origin = "https://staging.zaysine.online",
  appId = "33ec914a-eb01-4068-bb31-f9d71da2cb55";
const alias = "goldenrose-preview";
if (process.argv.includes("--child")) {
  const image = await readFile(
    "tests/fixtures/android/" + example.icon + ".webp",
  );
  const mode = process.env.CASE;
  let sent = false;
  global.fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.origin === "https://issuer.invalid") {
      assert.equal(
        url.searchParams.get("audience"),
        "zaysine-build-" + example.buildId,
      );
      return Response.json({ value: "disposable-token" });
    }
    assert.equal(url.origin, origin);
    assert.equal(url.pathname, "/api/studio/runner");
    assert.equal(
      new Headers(init?.headers).get("authorization"),
      "Bearer disposable-token",
    );
    if (init?.method === "PUT") {
      const body = Buffer.from(init.body as Uint8Array);
      assert.equal(new Headers(init.headers).get("x-checksum"), sha(body));
      assert(body.length > 100000);
      sent = true;
      return new Response(null, { status: 204 });
    }
    return Response.json({
      manifest: {
        ...example,
        appId,
        origin,
        source:
          mode === "SOURCE_MISMATCH" ? "0".repeat(40) : process.env.GITHUB_SHA,
        domain:
          mode === "MANIFEST_INVALID"
            ? "wrong.invalid"
            : "goldenrose.staging.zaysine.online",
        versionCode: Number(process.env.CODE),
        signing: {
          profile: "MERCHANT_PREVIEW",
          certificate: process.env.TEST_PIN,
        },
      },
      asset: image.toString("base64"),
      bytes: mode === "ARTWORK_INVALID" ? 1 : image.length,
      splashBytes: 0,
    });
  };
  await import("./android-ci");
  if (!process.exitCode) assert(sent);
} else {
  const dir = await mkdtemp(process.env.RUNNER_TEMP + "/golden-test-");
  try {
    const store = dir + "/fixture.jks",
      password = dir + "/fixture.pass";
    const pass = randomBytes(24).toString("hex");
    await writeFile(password, pass + "\r\n", { mode: 0o600 });
    const args = [
      "-storetype",
      "PKCS12",
      "-alias",
      alias,
      "-keystore",
      store,
      "-storepass:file",
      password,
    ];
    const generator = process.env.JAVA_HOME_25_X64 + "/bin/keytool";
    await exec(generator, [
      "-genkeypair",
      ...args,
      "-keyalg",
      "RSA",
      "-keysize",
      "3072",
      "-validity",
      "7",
      "-dname",
      "CN=Disposable Fixture",
    ]);
    await chmod(store, 0o600);
    const pin = sha(
      (await exec(generator, ["-exportcert", ...args], { encoding: "buffer" }))
        .stdout,
    );
    // JDK 17 reads the PKCS12 despite the legacy .jks suffix.
    assert.equal(
      sha(
        (
          await exec("keytool", ["-exportcert", ...args], {
            encoding: "buffer",
          })
        ).stdout,
      ),
      pin,
    );
    const encoded =
      (await readFile(store))
        .toString("base64")
        .match(/.{1,76}/g)!
        .join("\r\n") + " \r\n";
    const source = (await exec("git", ["rev-parse", "HEAD"])).stdout.trim();
    async function check(
      code: number,
      expected = "",
      extra: Record<string, string> = {},
    ) {
      const temp = await mkdtemp(dir + "/attempt-");
      const env: NodeJS.ProcessEnv = {
        NODE_ENV: "test",
        GITHUB_SHA: source,
        GITHUB_REF: "refs/heads/main",
        GITHUB_ACTIONS: "true",
        RUNNER_TEMP: temp,
        MANIFEST: "private",
        PREVIEW_STORE: encoded,
        PREVIEW_PASSWORD: pass + "\r\n",
        PREVIEW_APP: appId,
        PREVIEW_ALIAS: alias,
        STUDIO_RUNNER_ORIGIN: origin,
        REQUEST_ID: example.buildId,
        ACTIONS_ID_TOKEN_REQUEST_URL: "https://issuer.invalid/token",
        ACTIONS_ID_TOKEN_REQUEST_TOKEN: "disposable-request",
        CASE: expected,
        CODE: String(code),
        TEST_PIN: pin,
        ...extra,
      };
      for (const name of [
        "PATH",
        "HOME",
        "ANDROID_HOME",
        "ANDROID_USER_HOME",
        "BUNDLETOOL",
        "JAVA_HOME",
        "GRADLE_USER_HOME",
        "LANG",
      ])
        if (process.env[name]) env[name] = process.env[name];
      // Never print the child exception or captured output, even on assertion failure.
      let status = 0,
        output = "";
      try {
        const result = await exec(
          process.execPath,
          ["--import", "tsx", "scripts/preview-fixture.ts", "--child"],
          { env, timeout: 1400000 },
        );
        output = result.stderr + result.stdout;
      } catch (error) {
        const e = error as { code: number; stderr: string; stdout: string };
        status = e.code;
        output = e.stderr + e.stdout;
      }
      const safe =
        output.match(/Android build stage=[a-z]+ code=([A-Z0-9_]+)/)?.[1] ?? "";
      assert(
        ![
          pass,
          encoded.slice(0, 40),
          "disposable-token",
          "disposable-request",
        ].some((v) => output.includes(v)),
      );
      assert.equal(safe, expected);
      assert.equal(status, expected ? 1 : 0);
      assert(!(await readdir(temp)).some((n) => n.startsWith("preview-")));
      if (!expected) {
        const archive = temp + "/merchant/result.zip";
        assert.deepEqual(
          (await exec("unzip", ["-Z1", archive])).stdout
            .trim()
            .split("\n")
            .sort(),
          ["AAB", "APK", "certificate.txt"],
        );
        assert(
          (
            await readFile(temp + "/merchant/result/certificate.txt", "utf8")
          ).trim() === pin,
        );
      }
      console.log(
        "PASS",
        expected || "verified private APK and AAB version " + code,
      );
    }
    for (const mode of [
      "SOURCE_MISMATCH",
      "MANIFEST_INVALID",
      "ARTWORK_INVALID",
    ])
      await check(2, mode);
    await check(2, "PREVIEW_BINDING", { PREVIEW_APP: example.appId });
    await check(2, "CREDENTIAL_MISSING", { PREVIEW_STORE: "" });
    await check(2, "BASE64_INVALID", { PREVIEW_STORE: encoded + "@" });
    await check(2, "STORE_INVALID", { PREVIEW_STORE: "YWJjZA==" });
    await check(2, "PASSWORD_FORMAT", { PREVIEW_PASSWORD: "invalid\nline" });
    await check(2, "STORE_PASSWORD", { PREVIEW_PASSWORD: "wrong-secret" });
    await check(2, "ALIAS_INVALID", { PREVIEW_ALIAS: "absent" });
    await check(2, "PIN_MISMATCH", { TEST_PIN: "0".repeat(64) });
    await check(2);
    await check(3, "", {
      PREVIEW_PASSWORD: pass,
      PREVIEW_STORE: encoded.replace(/\s/g, ""),
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
