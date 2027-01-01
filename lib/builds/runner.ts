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
  return z
    .string()
    .regex(/^[1-9]\d+$/)
    .parse(p.run_id);
}
export async function exchange(req: Request, getKey: JWTVerifyGetKey = keys) {
  const id = z.uuid().parse(req.headers.get("x-build"));
  const run = await runnerIdentity(
    req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "",
    id,
    process.env.BUILD_COMMIT!,
    process.env.BUILD_REF!,
    getKey,
  );
  const eligible = ` FROM android_builds b JOIN android_runs r ON r.build=b.id
 JOIN mobile_applications a ON a.id=b.app JOIN stores s ON s.id=a.store_id JOIN users u ON u.id=b.actor
 WHERE b.id=$1 AND r.run_id=$2 AND b.provider='github' AND b.dispatch_mode='private' AND b.status='RUNNING'
 AND a.status='ACTIVE' AND NOT a.maintenance AND s.status='ACTIVE' AND NOT u.suspended AND u.deleted_at IS NULL AND u.role='ADMIN'
 AND a.store_id::text=b.manifest->>'storeId' AND a.identifier=b.manifest->>'package' AND a.id::text=b.manifest->>'appId'
 AND EXISTS(SELECT FROM mobile_configuration_revisions c WHERE c.application_id=a.id AND c.status='PUBLISHED' AND c.revision::text=b.manifest->>'revision')
 AND b.updated>now()-interval '30 minutes' AND s.brand_revision::text=b.manifest->>'brandingRevision'`;
  const [row] = await query(
    `SELECT b.manifest,b.digest,b.asset,b.splash ${eligible}`,
    [id, run],
  );
  if (!row) return new Response(null, { status: 409 });
  const manifest = validate(row.manifest, process.env.BUILD_COMMIT!);
  if (
    process.env.STUDIO_HOSTED === "true" &&
    (!manifest.origin || manifest.origin !== process.env.APP_URL)
  )
    throw Error("Controller mismatch");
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
    await query(
      "INSERT INTO android_events(build,status) VALUES($1,'ARTWORK_READ')",
      [id],
    );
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
  const size = z.coerce
    .number()
    .int()
    .positive()
    .max(120000000)
    .parse(req.headers.get("content-length"));
  const archive = Buffer.from(await req.arrayBuffer());
  if (archive.length !== size || sha(archive) !== req.headers.get("x-checksum"))
    throw Error();
  // Recheck the run and merchant after receiving the body. A cancellation
  // or a competing result must never look like an accepted upload.
  const [stored] = await query(
    `INSERT INTO studio_runner_results(build,archive,digest)
     SELECT b.id,$3,$4 ${eligible} AND b.digest=$5
     ON CONFLICT (build) DO NOTHING RETURNING build`,
    [id, run, archive, sha(archive), row.digest],
  );
  return new Response(null, { status: stored ? 204 : 409 });
}
