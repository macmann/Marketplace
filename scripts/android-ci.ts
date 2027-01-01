import { rm, readFile, mkdir, copyFile, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { compile, run } from "../lib/builds/compiler";
import { validate, sha } from "../lib/builds/manifest";
import fixture from "../tests/fixtures/android/example.json";
const source = process.env.GITHUB_SHA!,
  id = process.env.REQUEST_ID!;
const privateRun = process.env.MANIFEST === "private";
async function exchange(bytes?: Buffer) {
  const origin = new URL(process.env.STUDIO_RUNNER_ORIGIN!);
  if (
    origin.protocol !== "https:" ||
    (process.env.GITHUB_ACTIONS === "true" &&
      !["https://zaysine.online", "https://staging.zaysine.online"].includes(
        process.env.STUDIO_RUNNER_ORIGIN!,
      ))
  )
    throw Error("Invalid runner service");
  const url = new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL!);
  url.searchParams.set("audience", "zaysine-build-" + id);
  const jwt = await (
    await fetch(url, {
      headers: {
        authorization: "Bearer " + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN,
      },
    })
  ).json();
  if (!jwt.value) throw Error("No workload token");
  for (let i = 0; i < 15; i++) {
    const response = await fetch(new URL("/api/studio/runner", origin), {
      method: bytes ? "PUT" : "GET",
      redirect: "error",
      headers: {
        authorization: "Bearer " + jwt.value,
        "x-build": id,
        ...(bytes ? { "x-checksum": sha(bytes) } : {}),
      },
      body: bytes ? new Uint8Array(bytes) : undefined,
    });
    if (response.ok) return bytes ? null : response.json();
    if (response.status !== 409) throw Error("Transfer denied");
    await delay(3000);
  }
  throw Error("Run association timeout");
}
const input = privateRun ? await exchange() : null;
const m = validate(
  privateRun
    ? input.manifest
    : process.env.MANIFEST
      ? JSON.parse(process.env.MANIFEST)
      : { ...fixture, source },
  source,
);
if (id !== m.buildId) throw Error("Incorrect request");
if (privateRun) {
  const asset = Buffer.from(input.asset, "base64"),
    splash = input.splash ? Buffer.from(input.splash, "base64") : null;
  if (
    asset.length !== input.bytes ||
    asset.length > 2000000 ||
    sha(asset) !== m.icon ||
    (splash?.length ?? 0) !== input.splashBytes ||
    !!splash !== !!m.splash ||
    (splash && (splash.length > 2000000 || sha(splash) !== m.splash))
  )
    throw Error("Transfer mismatch");
}
const dir = process.env.RUNNER_TEMP + "/merchant";
const env = process.env;
const key = dir + ".jks",
  password = dir + ".password";
if (m.origin) {
  if (
    !privateRun ||
    env.GITHUB_REF !== "refs/heads/main" ||
    env.PREVIEW_APP !== m.appId ||
    !env.PREVIEW_STORE ||
    !env.PREVIEW_PASSWORD ||
    !env.PREVIEW_ALIAS ||
    env.STUDIO_RUNNER_ORIGIN !== m.origin
  )
    throw Error("Preview credentials unavailable");
  await writeFile(key, Buffer.from(env.PREVIEW_STORE, "base64"), {
    flag: "wx",
    mode: 0o600,
  });
  await writeFile(password, env.PREVIEW_PASSWORD, { flag: "wx", mode: 0o600 });
  Object.assign(env, {
    BUILD_KEYSTORE: key,
    BUILD_PASSWORD_FILE: password,
    BUILD_KEY_ALIAS: env.PREVIEW_ALIAS,
    BUILD_SIGNING_PROFILE: "MERCHANT_PREVIEW",
    BUILD_CERTIFICATE: m.signing!.certificate,
  });
}
delete env.PREVIEW_STORE;
delete env.PREVIEW_PASSWORD;
try {
  await compile(
    m,
    privateRun
      ? Buffer.from(input.asset, "base64")
      : await readFile("tests/fixtures/android/" + m.icon + ".webp"),
    dir,
    input?.splash ? Buffer.from(input.splash, "base64") : undefined,
  ).catch(() => {
    throw Error("Android compilation failed");
  });
} finally {
  if (m.origin)
    await Promise.all([key, password].map((file) => rm(file, { force: true })));
}
const certificate = (
  await run("python3", ["scripts/android-verify.py", dir])
).stdout.trim();
await mkdir(dir + "/result");
await writeFile(dir + "/result/certificate.txt", certificate);
for (const kind of m.outputs) {
  const path =
    kind === "APK"
      ? "apk/custom/debug/app-custom-debug.apk"
      : "bundle/customDebug/app-custom-debug.aab";
  await copyFile(dir + "/build/outputs/" + path, dir + "/result/" + kind);
}
if (privateRun) {
  await run("zip", ["-q", "../result.zip", "certificate.txt", ...m.outputs], {
    cwd: dir + "/result",
  });
  await exchange(await readFile(dir + "/result.zip"));
}
