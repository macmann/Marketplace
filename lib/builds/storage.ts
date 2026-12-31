import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { mkdir, readFile, writeFile, stat, rm } from "node:fs/promises";
import { isAbsolute, join, dirname } from "node:path";
import { transaction } from "../commerce/stores";
import { identity } from "../commerce/applications";
import { query } from "../db";
import { sha } from "./manifest";

export function storage(backend = process.env.BUILD_STORAGE ?? "local") {
  const e = process.env;
  function key(k: string) {
    if (!/^[a-zA-Z0-9_-]+(\/[a-zA-Z0-9_-]+)*\.(apk|aab)$/.test(k))
      throw Error("Invalid artifact path");
    return k;
  }
  if (backend === "local") {
    const root = e.BUILD_DIRECTORY;
    if (
      !root ||
      !isAbsolute(root) ||
      root.startsWith(process.cwd() + "/") ||
      root === process.cwd()
    )
      throw Error("Private directory required");
    const path = (k: string) => join(root, key(k));
    return {
      backend,
      async put(k: string, b: Buffer) {
        await mkdir(dirname(path(k)), { recursive: true, mode: 0o700 });
        await writeFile(path(k), b, { flag: "wx", mode: 0o600 });
      },
      get: (k: string) => readFile(path(k)),
      size: async (k: string) => (await stat(path(k))).size,
      remove: (k: string) => rm(path(k), { force: true }),
    };
  }
  const {
    BUILD_BUCKET: Bucket,
    BUILD_ENDPOINT: endpoint,
    BUILD_REGION: region,
    BUILD_ACCESS_KEY: accessKeyId,
    BUILD_SECRET_KEY: secretAccessKey,
  } = e;
  if (
    backend !== "s3" ||
    !Bucket ||
    !region ||
    !accessKeyId ||
    !secretAccessKey ||
    (endpoint &&
      new URL(endpoint).protocol !== "https:" &&
      !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(endpoint))
  )
    throw Error("Invalid artifact backend");
  const client = new S3Client({
    endpoint,
    region,
    forcePathStyle: e.BUILD_PATH_STYLE === "true",
    credentials: { accessKeyId, secretAccessKey },
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
  const params = (k: string) => ({ Bucket, Key: key(k) });
  return {
    backend,
    async put(k: string, b: Buffer) {
      await client.send(
        new PutObjectCommand({
          ...params(k),
          Body: b,
          IfNoneMatch: "*",
          ContentType: "application/octet-stream",
        }),
      );
    },
    async get(k: string) {
      const { Body } = await client.send(new GetObjectCommand(params(k)));
      return Buffer.from(await Body!.transformToByteArray());
    },
    size: async (k: string) =>
      (await client.send(new HeadObjectCommand(params(k)))).ContentLength,
    remove: async (k: string) => {
      await client.send(new DeleteObjectCommand(params(k)));
    },
  };
}

export async function download(actor: string, id: string) {
  const row = await transaction(actor, async (db, audit) => {
    await identity(db, actor, true);
    const [a] = (
      await db.query(
        `SELECT a.*,m.store_id FROM android_artifacts a JOIN android_builds b ON b.id=a.build
 JOIN mobile_applications m ON m.id=b.app AND m.store_id::text=b.manifest->>'storeId'
 JOIN stores s ON s.id=m.store_id AND s.status='ACTIVE' AND NOT m.maintenance AND m.identifier=b.manifest->>'package'
 WHERE a.id=$1 AND a.deleted IS NULL AND a.expires>now() AND b.status='SUCCEEDED' AND m.status='ACTIVE'`,
        [id],
      )
    ).rows;
    if (!a) throw Error("Unavailable");
    await audit(a.store_id, "artifact.read", id);
    return a;
  });
  const bytes = await storage(row.backend).get(row.object_key);
  if (sha(bytes) !== row.digest) throw Error("Integrity error");
  return { filename: row.filename as string, bytes, kind: row.kind };
}
export function retention(kind: string) {
  const days = Number(process.env["BUILD_" + kind + "_DAYS"] ?? 30);
  if (!Number.isInteger(days) || days < 1 || days > 365)
    throw Error("Invalid retention");
  return days;
}
export async function cleanup(dryRun = false) {
  const candidates =
    await query(`SELECT a.*,b.manifest FROM android_artifacts a JOIN android_builds b ON b.id=a.build
 WHERE deleted IS NULL AND expires<=now() AND (cleanup_after IS NULL OR cleanup_after<=now())
 AND b.manifest->>'profile'='DEVELOPMENT' ORDER BY expires LIMIT 50`);
  if (!dryRun)
    for (const a of candidates) {
      const m = a.manifest;
      const expected = [
        "android",
        m.storeId,
        m.appId,
        "preview",
        a.build,
        m.slug + "-preview-" + m.versionCode + "." + a.kind.toLowerCase(),
      ].join("/");
      try {
        if (expected !== a.object_key) throw Error("Unexpected artifact path");
        await storage(a.backend).remove(a.object_key);
        await query(
          "UPDATE android_artifacts SET deleted=now(),cleanup_attempts=cleanup_attempts+1 WHERE id=$1",
          [a.id],
        );
      } catch {
        await query(
          "UPDATE android_artifacts SET cleanup_after=now()+least(60,power(2,least(cleanup_attempts,6)))*interval '1 minute',cleanup_attempts=cleanup_attempts+1 WHERE id=$1",
          [a.id],
        );
      }
    }
  return candidates.map(({ id, bytes }) => ({ id, bytes }));
}
