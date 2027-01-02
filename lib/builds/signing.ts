import { z } from "zod";
import { lstat, readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { BuildFailure, step } from "./diagnostics";
import { type Manifest } from "./manifest";
export const profiles = [
  "EPHEMERAL_DEVELOPMENT",
  "PERSISTENT_DEVELOPMENT",
  "MERCHANT_PREVIEW",
  "DIRECT_DISTRIBUTION_RELEASE",
  "PLAY_UPLOAD",
  "PLAY_APP_SIGNING_REFERENCE",
] as const;
export function signing(env = process.env) {
  const profile = z
    .enum(profiles)
    .parse(env.BUILD_SIGNING_PROFILE ?? profiles[0]);
  if (profile === profiles[0]) return undefined;
  if (profile !== profiles[1] && profile !== profiles[2])
    throw Error("Release signing disabled");
  return {
    profile,
    certificate: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .parse(env.BUILD_CERTIFICATE),
  };
}
export async function verifySigner(m: Manifest) {
  const pin = await step("PIN_MISMATCH", () => signing());
  if (
    pin?.profile !== m.signing?.profile ||
    pin?.certificate !== m.signing?.certificate
  )
    throw new BuildFailure("PIN_MISMATCH");
  if (!pin) return;
  const {
    BUILD_KEYSTORE: store,
    BUILD_PASSWORD_FILE: password,
    BUILD_KEY_ALIAS: alias,
  } = process.env;
  if (!store || !password || !alias)
    throw new BuildFailure("CREDENTIAL_MISSING");
  if (!/^[a-zA-Z0-9_.-]+$/.test(alias)) throw new BuildFailure("ALIAS_INVALID");
  const kind = await step("FILE_ACCESS", async () => {
    for (const file of [store, password]) {
      const info = await lstat(file);
      if (
        !isAbsolute(file) ||
        !info.isFile() ||
        (info.mode & 0o077) !== 0 ||
        info.uid !== process.getuid?.()
      )
        throw new BuildFailure("FILE_ACCESS");
    }
    const value = (await readFile(password, "utf8")).replace(/[\r\n]+$/, "");
    if (!value || /[\r\n\0]/.test(value))
      throw new BuildFailure("PASSWORD_FORMAT");
    const data = await readFile(store);
    if (data.length < 4) throw new BuildFailure("STORE_INVALID");
    if (data.readUInt32BE() === 0xfeedfeed) return "JKS";
    if (data[0] !== 0x30) throw new BuildFailure("STORE_INVALID");
    return "PKCS12";
  });
  const errors = {
    11: "STORE_INVALID",
    12: "STORE_PASSWORD",
    13: "ALIAS_INVALID",
    14: "PRIVATE_KEY",
    15: "PIN_MISMATCH",
  } as const;
  try {
    await promisify(execFile)("java", ["scripts/PreviewKey.java"], {
      timeout: 30000,
      env: { ...process.env, BUILD_STORE_TYPE: kind },
    });
  } catch (e) {
    const status = (e as { code?: number }).code;
    throw new BuildFailure(
      status && Object.hasOwn(errors, status)
        ? errors[status as keyof typeof errors]
        : "PREFLIGHT_TOOL",
    );
  }
  return kind;
}
