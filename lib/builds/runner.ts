import { createHash } from "node:crypto";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { z } from "zod";
import { query } from "../db";
import { validate, sha } from "./manifest";
const issuer = "https://token.actions.githubusercontent.com";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"));
export async function runnerIdentity(
  token: string,
  build: string,
  source: string,
  ref: string,
  getKey: JWTVerifyGetKey = keys,
  claims?: { environment?: unknown },
) {
  z.uuid().parse(build);
  if (!["wl-07.1", "wl-07", "main"].includes(ref)) throw Error();
  const { payload: p } = await jwtVerify(token, getKey, {
    issuer,
    audience: "zaysine-build-" + build,
    algorithms: ["RS256"],
    maxTokenAge: 300,
    requiredClaims: ["exp", "iat", "run_id"],
  });
  if (
    p.repository !== "macmann/Marketplace" ||
    p.event_name !== "workflow_dispatch" ||
    p.sha !== source ||
    p.workflow_sha !== source ||
    p.run_attempt !== "1" ||
    p.ref !== "refs/heads/" + ref ||
    p.workflow_ref !==
      "macmann/Marketplace/.github/workflows/android-white-label-build.yml@refs/heads/" +
        ref
  )
    throw Error();
  if (claims) claims.environment = p.environment;
  return z
    .string()
    .regex(/^[1-9]\d+$/)
    .parse(p.run_id);
}
export type Transfer = {
  code: string;
  expectedBytes?: number;
  receivedBytes?: number;
};
export async function exchange(
  req: Request,
  getKey: JWTVerifyGetKey = keys,
  log: Transfer = { code: "START" },
) {
  function respond(code: string, status: number) {
    log.code = code;
    return new Response(null, { status });
  }
  if (!req.headers.get("authorization")) return respond("AUTH_MISSING", 401);
  log.code = "BUILD_INVALID";
  const id = z.uuid().parse(req.headers.get("x-build"));
  log.code = "IDENTITY_INVALID";
  const claims: { environment?: unknown } = {};
  const run = await runnerIdentity(
    req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "",
    id,
    process.env.BUILD_COMMIT!,
    process.env.BUILD_REF!,
    getKey,
    claims,
  );
  log.code = "DATABASE_FAILURE";
  const eligible = ` FROM android_builds b JOIN android_runs r ON r.build=b.id
 JOIN mobile_applications a ON a.id=b.app JOIN stores s ON s.id=a.store_id JOIN users u ON u.id=b.actor
 WHERE b.id=$1 AND r.run_id=$2 AND b.provider='github' AND b.dispatch_mode='private' AND b.status='RUNNING'
 AND a.status='ACTIVE' AND NOT a.maintenance AND s.status='ACTIVE' AND NOT u.suspended AND u.deleted_at IS NULL AND u.role='ADMIN'
 AND a.store_id::text=b.manifest->>'storeId' AND a.identifier=b.manifest->>'package' AND a.id::text=b.manifest->>'appId'
 AND EXISTS(SELECT FROM mobile_configuration_revisions c WHERE c.application_id=a.id AND c.status='PUBLISHED' AND c.revision::text=b.manifest->>'revision')
 AND (b.manifest->'signing'->>'managed' IS DISTINCT FROM 'true' OR EXISTS(
 SELECT FROM factory_signers k WHERE k.app=b.app AND k.store=s.id AND k.package=a.identifier AND k.origin=b.manifest->>'origin' AND k.certificate=b.manifest->'signing'->>'certificate' AND NOT k.suspended))
 AND b.updated>now()-interval '30 minutes' AND s.brand_revision::text=b.manifest->>'brandingRevision'`;
  const [row] = await query(
    `SELECT b.manifest,b.digest,b.asset,b.splash ${eligible}`,
    [id, run],
  );
  async function conflict() {
    const [state] = await query(
      `SELECT b.status,b.updated<=now()-interval '30 minutes' expired,
    EXISTS(SELECT FROM studio_runner_results WHERE build=b.id) duplicate
    FROM android_builds b JOIN android_runs r ON r.build=b.id WHERE b.id=$1 AND r.run_id=$2`,
      [id, run],
    );
    return respond(
      state?.status?.startsWith("CANCEL")
        ? "BUILD_CANCELLED"
        : state?.expired
          ? "BUILD_EXPIRED"
          : state?.duplicate
            ? "ARCHIVE_DUPLICATE"
            : "ASSOCIATION_INVALID",
      409,
    );
  }
  if (!row) return conflict();
  log.code = "ASSOCIATION_INVALID";
  const manifest = validate(row.manifest, process.env.BUILD_COMMIT!);
  if (
    process.env.STUDIO_HOSTED === "true" &&
    (!manifest.origin || manifest.origin !== process.env.APP_URL)
  )
    throw Error("Controller mismatch");
  if (
    manifest.signing?.managed
      ? claims.environment !== "factory-preview" ||
        process.env.FACTORY_ENABLED !== "true"
      : claims.environment === "factory-preview" ||
        (manifest.origin &&
          process.env.STUDIO_HOSTED === "true" &&
          claims.environment !== "preview-" + manifest.appId)
  )
    return respond("IDENTITY_INVALID", 403);
  if (manifest.buildId !== id || sha(JSON.stringify(manifest)) !== row.digest)
    throw Error();
  if (
    !row.asset ||
    row.asset.length > 2000000 ||
    sha(row.asset) !== manifest.icon ||
    !!row.splash !== !!manifest.splash ||
    (row.splash &&
      (row.splash.length > 2000000 || sha(row.splash) !== manifest.splash))
  )
    throw Error("Invalid input");
  if (req.method === "GET") {
    log.code = "DATABASE_FAILURE";
    await query(
      "INSERT INTO android_events(build,status) VALUES($1,'ARTWORK_READ')",
      [id],
    );
    log.code = "ARTWORK_READ";
    return Response.json(
      {
        manifest,
        bytes: row.asset.length,
        splashBytes: row.splash?.length ?? 0,
        asset: row.asset.toString("base64"),
        splash: row.splash?.toString("base64"),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  const length = req.headers.get("content-length");
  if (length === null) return respond("LENGTH_MISSING", 411);
  if (!/^[1-9]\d*$/.test(length)) return respond("LENGTH_INVALID", 400);
  const size = Number(length);
  if (Number.isSafeInteger(size)) log.expectedBytes = size;
  log.receivedBytes = 0;
  if (size > 120000000) return respond("ARCHIVE_OVERSIZED", 413);
  if (!req.body) return respond("BODY_TRUNCATED", 422);
  const reader = req.body.getReader();
  const hash = createHash("sha256");
  // One bounded bytea parameter. Never persist an unfilled buffer.
  const archive = Buffer.allocUnsafe(size);
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const offset: number = log.receivedBytes;
      log.receivedBytes += value.byteLength;
      if (log.receivedBytes > size) return respond("LENGTH_INVALID", 400);
      archive.set(value, offset);
      hash.update(value);
    }
  } catch {
    return respond("BODY_TRUNCATED", 422);
  } finally {
    reader.releaseLock();
  }
  if (log.receivedBytes !== size) return respond("BODY_TRUNCATED", 422);
  const digest = hash.digest("hex");
  if (digest !== req.headers.get("x-checksum"))
    return respond("CHECKSUM_MISMATCH", 422);
  log.code = "PERSISTENCE_FAILURE";
  // Recheck the run and merchant after receiving the body. A cancellation
  // or a competing result must never look like an accepted upload.
  const [stored] = await query(
    `INSERT INTO studio_runner_results(build,archive,digest)
     SELECT b.id,$3,$4 ${eligible} AND b.digest=$5 FOR UPDATE OF b
     ON CONFLICT (build) DO NOTHING RETURNING build`,
    [id, run, archive, digest, row.digest],
  );
  return stored ? respond("ARCHIVE_ACCEPTED", 204) : conflict();
}
