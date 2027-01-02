import { pool, query } from "../lib/db";
import { storage } from "../lib/builds/storage";
import { sha } from "../lib/builds/manifest";
import { run } from "../lib/builds/compiler";
import { randomUUID } from "node:crypto";
import { readFile, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { z } from "zod";
import { ensure } from "../lib/commerce/profile";
const origin = process.env.APP_URL,
  tools = process.env.ANDROID_HOME + "/build-tools/35.0.0/";
const [, , command, file, min] = process.argv;
try {
  ensure(
    origin === "https://staging.zaysine.online" &&
      process.env.DEPLOYMENT_ENV === "staging" &&
      process.env.BUILD_STORAGE === "s3",
  );
  const [app] = await query(
    "SELECT * FROM mobile_applications WHERE identifier='online.zaysine.merchant' AND audience='MERCHANT' AND platform='ANDROID' AND status='ACTIVE' AND NOT maintenance",
  );
  ensure(app);
  const id = randomUUID(),
    key = "merchant/" + id + ".apk";
  let version = 0,
    digest = "",
    certificate = "",
    minimum = 0;
  if (command === "approve") {
    const apk = await readFile(file);
    digest = sha(apk);
    ensure(digest === process.env.MERCHANT_APPROVED_SHA256);
    const dir = await mkdtemp(tmpdir() + "/release-");
    try {
      const path = dir + "/merchant.apk";
      await writeFile(path, apk, { mode: 0o600 });
      const certs = [
        ...(
          await run(tools + "apksigner", ["verify", "--print-certs", path])
        ).stdout.matchAll(/certificate SHA-256 digest: (\w+)/g),
      ];
      ensure(
        certs.length === 1 &&
          certs[0][1] === process.env.MERCHANT_APPROVED_CERT,
      );
      certificate = certs[0][1];
      const info = (await run(tools + "aapt", ["dump", "badging", path]))
        .stdout;
      version = Number(
        info.match(
          /package: name='online\.zaysine\.merchant\.staging' versionCode='(\d+)'/,
        )?.[1],
      );
      minimum = z.coerce.number().int().positive().parse(min);
      ensure(
        version >= minimum &&
          minimum >= app.minimum_build &&
          !info.includes("application-debuggable"),
      );
      const dex = (
        await run("unzip", ["-p", path, "classes*.dex"], {
          encoding: "buffer",
          maxBuffer: 150000000,
        })
      ).stdout;
      ensure(dex.includes(app.id) && dex.includes(origin));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
    await storage().put(key, apk);
    ensure(sha(await storage().get(key)) === digest);
  } else ensure(command === "retire");
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    await db.query("LOCK TABLE merchant_releases IN EXCLUSIVE MODE");
    if (command === "approve") {
      ensure(
        !(
          await db.query(
            "SELECT FROM merchant_releases WHERE origin=$1 AND (version>=$2 OR app<>$3 OR certificate<>$4 OR minimum>$5)",
            [origin, version, app.id, certificate, minimum],
          )
        ).rowCount,
      );
      await db.query(
        "UPDATE merchant_releases SET status='PREVIOUS' WHERE origin=$1 AND status='CURRENT'",
        [origin],
      );
      await db.query(
        "INSERT INTO merchant_releases(id,app,origin,version,minimum,certificate,digest,object_key,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'CURRENT')",
        [id, app.id, origin, version, minimum, certificate, digest, key],
      );
    } else
      ensure(
        (
          await db.query(
            "UPDATE merchant_releases SET status='RETIRED' WHERE id=$1 AND origin=$2 AND status<>'RETIRED'",
            [file, origin],
          )
        ).rowCount,
      );
    await db.query(
      "UPDATE factory_jobs SET state=CASE WHEN EXISTS(SELECT FROM merchant_releases WHERE status='CURRENT' AND origin=$1) THEN 'READY' ELSE 'PARTIALLY_READY' END WHERE state IN ('READY','PARTIALLY_READY')",
      [origin],
    );
    await db.query("INSERT INTO factory_events(action) VALUES($1)", [
      "RELEASE_" + command + ":" + (command === "approve" ? id : file),
    ]);
    await db.query("COMMIT");
    console.log("Merchant release", command, version, digest);
  } catch {
    await db.query("ROLLBACK");
    throw Error();
  } finally {
    db.release();
  }
} catch {
  console.error("Merchant release rejected");
  process.exitCode = 1;
} finally {
  await pool.end();
}
