import { z } from "zod";
import { stat } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { sha, type Manifest } from "./manifest";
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
  const pin = signing();
  if (
    pin?.profile !== m.signing?.profile ||
    pin?.certificate !== m.signing?.certificate
  )
    throw Error("Signing profile mismatch");
  if (!pin) return;
  const {
    BUILD_KEYSTORE: store,
    BUILD_PASSWORD_FILE: password,
    BUILD_KEY_ALIAS: alias,
  } = process.env;
  if (
    !store ||
    !password ||
    !alias ||
    !isAbsolute(store) ||
    !isAbsolute(password) ||
    !/^[a-zA-Z0-9_.-]+$/.test(alias)
  )
    throw Error("Missing signing material");
  for (const file of [store, password]) {
    const info = await stat(file);
    if (!info.isFile() || (info.mode & 0o077) !== 0)
      throw Error("Private signing file required");
  }
  const result = await promisify(execFile)(
    "keytool",
    [
      "-exportcert",
      "-keystore",
      store,
      "-alias",
      alias,
      "-storepass:file",
      password,
    ],
    { encoding: "buffer", timeout: 20000 },
  );
  if (sha(result.stdout) !== pin.certificate) throw Error("Signer changed");
}
