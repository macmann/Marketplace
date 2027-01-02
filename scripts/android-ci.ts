import { diagnostic, step, BuildFailure } from "../lib/builds/diagnostics";
import {
  mkdtemp,
  rm,
  readFile,
  mkdir,
  copyFile,
  writeFile,
} from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { compile, run } from "../lib/builds/compiler";
import { validate, sha } from "../lib/builds/manifest";
import fixture from "../tests/fixtures/android/example.json";
const source = process.env.GITHUB_SHA!,
  id = process.env.REQUEST_ID!;
const privateRun = process.env.MANIFEST === "private";
const env = process.env;
const tokenUrl = env.ACTIONS_ID_TOKEN_REQUEST_URL;
const token = env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
const encodedStore = env.PREVIEW_STORE,
  secret = env.PREVIEW_PASSWORD,
  alias = env.PREVIEW_ALIAS;
for (const name of [
  "PREVIEW_STORE",
  "PREVIEW_PASSWORD",
  "PREVIEW_ALIAS",
  "ACTIONS_ID_TOKEN_REQUEST_URL",
  "ACTIONS_ID_TOKEN_REQUEST_TOKEN",
])
  delete env[name];
async function exchange(bytes?: Buffer<ArrayBuffer>) {
  const origin = new URL(process.env.STUDIO_RUNNER_ORIGIN!);
  if (
    origin.protocol !== "https:" ||
    (process.env.GITHUB_ACTIONS === "true" &&
      !["https://zaysine.online", "https://staging.zaysine.online"].includes(
        process.env.STUDIO_RUNNER_ORIGIN!,
      ))
  )
    throw Error("Invalid runner service");
  const url = new URL(tokenUrl!);
  url.searchParams.set("audience", "zaysine-build-" + id);
  const issued = await fetch(url, {
    redirect: "error",
    headers: {
      authorization: "Bearer " + token,
    },
  });
  if (!issued.ok) throw new BuildFailure("HTTP_REJECTED");
  const jwt = await issued.json().catch(() => null);
  if (!jwt?.value) throw new BuildFailure("HTTP_REJECTED");
  for (let i = 0; i < 15; i++) {
    const response = await fetch(new URL("/api/studio/runner", origin), {
      method: bytes ? "PUT" : "GET",
      redirect: "error",
      headers: {
        authorization: "Bearer " + jwt.value,
        "x-build": id,
        ...(bytes ? { "x-checksum": sha(bytes) } : {}),
      },
      body: bytes
        ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
        : undefined,
    });
    if (bytes ? response.status === 204 : response.ok)
      return bytes ? null : response.json();
    if (bytes || response.status !== 409)
      throw new BuildFailure(
        response.status === 422 ? "INTEGRITY_REJECTED" : "HTTP_REJECTED",
      );
    await delay(3000);
  }
  throw Error("Run association timeout");
}
function decode(value: string) {
  const canonical = value.replace(/[ \t\r\n]/g, "");
  const bytes = Buffer.from(canonical, "base64");
  if (!bytes.length || bytes.toString("base64") !== canonical) throw Error();
  return bytes;
}
async function main() {
  const input = privateRun
    ? await step("MANIFEST_FETCH", () => exchange())
    : null;
  const m = await step("MANIFEST_INVALID", () => {
    const raw = privateRun
      ? input.manifest
      : env.MANIFEST
        ? JSON.parse(env.MANIFEST)
        : { ...fixture, source };
    if (raw?.source !== source) throw new BuildFailure("SOURCE_MISMATCH");
    const manifest = validate(raw, source);
    if (id !== manifest.buildId) throw new BuildFailure("MANIFEST_INVALID");
    return manifest;
  });
  const { asset, splash } = await step("ARTWORK_INVALID", async () => {
    const asset = privateRun
      ? decode(input.asset)
      : await readFile("tests/fixtures/android/" + m.icon + ".webp");
    const splash = input?.splash ? decode(input.splash) : undefined;
    if (
      asset.length > 2000000 ||
      sha(asset) !== m.icon ||
      (privateRun &&
        (asset.length !== input.bytes ||
          (splash?.length ?? 0) !== input.splashBytes)) ||
      !!splash !== !!m.splash ||
      (splash && (splash.length > 2000000 || sha(splash) !== m.splash))
    )
      throw Error();
    return { asset, splash };
  });
  const dir = env.RUNNER_TEMP + "/merchant";
  let vault: string | undefined;
  try {
    if (m.signing?.managed) {
      if (
        !privateRun ||
        env.FACTORY_MODE !== "unsigned" ||
        env.GITHUB_REF !== "refs/heads/main" ||
        env.PREVIEW_APP !== m.appId ||
        env.STUDIO_RUNNER_ORIGIN !== m.origin ||
        encodedStore ||
        secret ||
        alias
      )
        throw new BuildFailure("PREVIEW_BINDING");
    } else if (m.origin) {
      if (
        !privateRun ||
        env.GITHUB_REF !== "refs/heads/main" ||
        env.PREVIEW_APP !== m.appId ||
        env.STUDIO_RUNNER_ORIGIN !== m.origin
      )
        throw new BuildFailure("PREVIEW_BINDING");
      if (!encodedStore || !secret || !alias)
        throw new BuildFailure("CREDENTIAL_MISSING");
      const data = await step("BASE64_INVALID", () => decode(encodedStore));
      const pass = secret.replace(/[\r\n]+$/, "");
      if (!pass || /[\r\n\0]/.test(pass))
        throw new BuildFailure("PASSWORD_FORMAT");
      vault = await step("FILE_ACCESS", () =>
        mkdtemp(env.RUNNER_TEMP + "/preview-"),
      );
      const key = vault + "/preview.p12",
        password = vault + "/password";
      await step("FILE_ACCESS", async () => {
        await writeFile(key, data, { flag: "wx", mode: 0o600 });
        await writeFile(password, pass, { flag: "wx", mode: 0o600 });
      });
      Object.assign(env, {
        BUILD_KEYSTORE: key,
        BUILD_PASSWORD_FILE: password,
        BUILD_KEY_ALIAS: alias,
        BUILD_SIGNING_PROFILE: "MERCHANT_PREVIEW",
        BUILD_CERTIFICATE: m.signing!.certificate,
      });
    }
    await compile(m, asset, dir, splash);
  } finally {
    if (vault)
      await step("FILE_ACCESS", () =>
        rm(vault!, { recursive: true, force: true }),
      );
  }
  await step("ARTIFACT_INVALID", async () => {
    if (m.signing?.managed && m.outputs.includes("APK")) {
      const base = dir + "/build/outputs/apk/custom/debug/app-custom-debug";
      await copyFile(base + "-unsigned.apk", base + ".apk");
    }
    const certificate = (
      await run("python3", [
        "scripts/android-verify.py",
        dir,
        ...(m.signing?.managed ? ["--unsigned"] : []),
      ])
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
  });
  if (privateRun) {
    const archive = await step("PACKAGE_FAILED", async () => {
      await run(
        "zip",
        ["-q", "../result.zip", "certificate.txt", ...m.outputs],
        {
          cwd: dir + "/result",
        },
      );
      return readFile(dir + "/result.zip");
    });
    await step("NETWORK_FAILED", () => exchange(archive));
  }
}
try {
  await main();
} catch (error) {
  console.error(diagnostic(error));
  process.exitCode = 1;
}
