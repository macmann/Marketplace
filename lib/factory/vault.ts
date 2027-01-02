// Verifier process only. No imports from web routes.
import {
  X509Certificate,
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";
import { mkdtemp, readFile, writeFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { query, pool } from "../db";
import { run } from "../builds/compiler";
import { sha, type Manifest } from "../builds/manifest";
type Binding = {
  app: string;
  store: string;
  package: string;
  origin: string;
  certificate: string;
};
function context(b: Binding) {
  return Buffer.from(
    JSON.stringify([
      "MERCHANT_PREVIEW",
      b.origin,
      b.app,
      b.store,
      b.package,
      b.certificate,
    ]),
  );
}
async function root(path = process.env.FACTORY_KEY_FILE) {
  if (!path || (await stat(path)).mode & 0o077) throw Error("Key permissions");
  const key = await readFile(path);
  if (key.length !== 32) throw Error("Key length");
  return key;
}
export function seal(key: Buffer, b: Binding, bytes: Buffer) {
  const nonce = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(context(b));
  const data = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), data]);
}
export function open(key: Buffer, b: Binding, bytes: Buffer) {
  const cipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
  cipher.setAAD(context(b));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]);
}
async function temporary<T>(
  work: (store: string, password: string) => Promise<T>,
) {
  const dir = await mkdtemp((process.env.FACTORY_TMP || tmpdir()) + "/sign-");
  try {
    return await work(dir + "/preview.p12", dir + "/pass");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
const args = (store: string, password: string) => [
  "-keystore",
  store,
  "-storetype",
  "PKCS12",
  "-alias",
  "preview",
  "-storepass:file",
  password,
];
async function inspect(store: string, password: string) {
  const { stdout } = await run(
    "keytool",
    ["-exportcert", ...args(store, password)],
    { encoding: "buffer" },
  );
  return {
    certificate: sha(stdout),
    expires: new Date(new X509Certificate(stdout).validTo),
  };
}
export async function checkVault() {
  const key = await root();
  const rows = await query<Binding & { sealed: Buffer; expires: Date }>(
    "SELECT * FROM factory_signers ORDER BY app",
  );
  for (const row of rows) {
    if (row.origin !== process.env.APP_URL) throw Error("Wrong environment");
    const data = open(key, row, row.sealed);
    try {
      await temporary(async (store, password) => {
        await writeFile(password, data.subarray(0, 64), { mode: 0o600 });
        await writeFile(store, data.subarray(64), { mode: 0o600 });
        const pin = await inspect(store, password);
        if (
          pin.certificate !== row.certificate ||
          pin.expires.getTime() !== row.expires.getTime()
        )
          throw Error("Wrong signer");
      });
    } finally {
      data.fill(0);
    }
  }
  return rows.length;
}
export async function generateKey(binding: Omit<Binding, "certificate">) {
  const key = await root();
  return temporary(async (store, password) => {
    const secret = randomBytes(32).toString("hex");
    await writeFile(password, secret, { mode: 0o600 });
    await run(
      "keytool",
      [
        "-genkeypair",
        ...args(store, password),
        "-keyalg",
        "RSA",
        "-keysize",
        "3072",
        "-validity",
        "10000",
        "-dname",
        "CN=ZaySine Preview",
      ],
      { timeout: 60000 },
    );
    const { certificate, expires } = await inspect(store, password);
    return {
      certificate,
      expires,
      sealed: seal(
        key,
        { ...binding, certificate },
        Buffer.concat([Buffer.from(secret), await readFile(store)]),
      ),
    };
  });
}
export async function signPreview(m: Manifest, dir: string) {
  if (
    !m.signing?.managed ||
    m.origin !== process.env.APP_URL ||
    m.source !== process.env.BUILD_COMMIT ||
    process.env.FACTORY_ENABLED !== "true"
  )
    throw Error("Binding");
  await run("python3", ["scripts/android-verify.py", dir, "--unsigned"], {
    timeout: 300000,
  });
  const [entry] = await query(
    `SELECT k.sealed FROM factory_signers k JOIN android_builds b ON b.app=k.app
 JOIN android_runs r ON r.build=b.id JOIN studio_runner_results x ON x.build=b.id
 JOIN mobile_applications a ON a.id=k.app AND a.store_id=k.store AND a.identifier=k.package
 JOIN stores s ON s.id=k.store
 WHERE k.app=$1 AND k.store=$2 AND k.certificate=$3 AND k.origin=$4 AND k.package=$5 AND NOT k.suspended AND k.expires>now() AND b.id=$6 AND b.digest=$7
 AND b.status='VERIFYING' AND b.provider='github' AND b.dispatch_mode='private' AND s.status='ACTIVE' AND a.status='ACTIVE' AND NOT a.maintenance`,
    [
      m.appId,
      m.storeId,
      m.signing.certificate,
      m.origin,
      m.package,
      m.buildId,
      sha(JSON.stringify(m)),
    ],
  );
  if (!entry) throw Error("Withdrawn");
  const bytes = open(
    await root(),
    {
      app: m.appId,
      store: m.storeId,
      origin: m.origin!,
      package: m.package,
      certificate: m.signing.certificate,
    },
    entry.sealed,
  );
  try {
    await temporary(async (store, password) => {
      await writeFile(password, bytes.subarray(0, 64), { mode: 0o600 });
      await writeFile(store, bytes.subarray(64), { mode: 0o600 });
      if (
        (await inspect(store, password)).certificate !== m.signing!.certificate
      )
        throw Error("Pin");
      if (m.outputs.includes("APK"))
        await run(
          process.env.ANDROID_HOME + "/build-tools/35.0.0/apksigner",
          [
            "sign",
            "--ks",
            store,
            "--ks-key-alias",
            "preview",
            "--ks-pass",
            "file:" + password,
            dir + "/build/outputs/apk/custom/debug/app-custom-debug.apk",
          ],
          { timeout: 120000 },
        );
      if (m.outputs.includes("AAB"))
        await run("python3", ["scripts/android-sign.py", dir], {
          timeout: 120000,
          env: {
            ...process.env,
            BUILD_STORE_TYPE: "PKCS12",
            BUILD_KEYSTORE: store,
            BUILD_PASSWORD_FILE: password,
            BUILD_KEY_ALIAS: "preview",
          },
        });
    });
  } finally {
    bytes.fill(0);
  }
}
export async function rotate(nextPath: string) {
  const key = await root(),
    next = await root(nextPath);
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    await db.query("LOCK TABLE factory_signers IN EXCLUSIVE MODE");
    for (const row of (await db.query("SELECT * FROM factory_signers")).rows) {
      const bytes = open(key, row, row.sealed);
      try {
        const encrypted = seal(next, row, bytes);
        if (!open(next, row, encrypted).equals(bytes)) throw Error();
        await db.query(
          "UPDATE factory_signers SET sealed=$2,rotated=now() WHERE app=$1",
          [row.app, encrypted],
        );
      } finally {
        bytes.fill(0);
      }
    }
    await db.query("INSERT INTO factory_events(action) VALUES('KEY_ROTATION')");
    await db.query("COMMIT");
  } catch {
    await db.query("ROLLBACK");
    throw Error("Rotation failed");
  } finally {
    db.release();
  }
}
