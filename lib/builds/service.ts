import { resolveSigner } from "../factory/registry";
import { monogram } from "./manifest";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { transaction } from "../commerce/stores";
import { identity } from "../commerce/applications";
import { studioEnvironment, hosted } from "../builds/environment";
import { liveStore, templateOf } from "../mobile/configuration";
import {
  decision,
  validate,
  sha,
  outputs,
  version,
  fingerprint,
} from "./manifest";

const proposal = {
  app: z.uuid(),
  versionName: version,
  outputs,
  secondary: z.string().regex(/^#[0-9a-fA-F]{6}$/),
};
const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("plan"), ...proposal }),
  z.strictObject({ action: z.literal("request"), ...proposal, key: z.uuid() }),
  z.strictObject({ action: z.literal("retry"), id: z.uuid(), key: z.uuid() }),
  z.strictObject({
    action: z.enum(["cancel", "inspect", "events", "artifacts"]),
    id: z.uuid(),
  }),
  z.strictObject({ action: z.literal("applications") }),
  z.strictObject({
    action: z.literal("history"),
    app: z.uuid().optional(),
    offset: z.int().nonnegative().default(0),
  }),
]);
export function operateBuild(actor: string, input: unknown) {
  const parsed = command.safeParse(input);
  if (!parsed.success) {
    if ((input as { action?: unknown })?.action === "plan")
      return transaction(actor, async (db) => {
        await identity(db, actor, true);
        return {
          action: "UNSUPPORTED_CONFIGURATION",
          fields: parsed.error.issues.map((i) => i.path.join(".")),
        };
      });
    throw Error("Invalid build operation");
  }
  return transaction(actor, (db, audit) =>
    buildCommand(actor, parsed.data, db, audit),
  );
}
type Work = Parameters<Parameters<typeof transaction>[1]>;
export async function buildCommand(
  actor: string,
  input: unknown,
  db: Work[0],
  audit: Work[1],
) {
  const c = command.parse(input);
  await identity(db, actor, true);
  const rows = async (sql: string, ...args: unknown[]) =>
    (await db.query(sql, args)).rows;
  if (c.action === "applications")
    return rows(
      "SELECT id,identifier,status,display_name FROM mobile_applications WHERE platform='ANDROID' AND audience='CUSTOMER' ORDER BY identifier",
    );
  if (c.action === "history")
    return rows(
      "SELECT id,app,status,version,created,updated,failure FROM android_builds WHERE ($1::uuid IS NULL OR app=$1) ORDER BY created DESC LIMIT 50 OFFSET $2",
      c.app ?? null,
      c.offset,
    );
  if (c.action === "inspect")
    return rows(
      "SELECT id,status,manifest,digest,fingerprint,failure,run_id,progress FROM android_builds LEFT JOIN android_runs ON build=id WHERE id=$1",
      c.id,
    );
  if (c.action === "events")
    return rows(
      "SELECT status,occurred FROM android_events WHERE build=$1 ORDER BY seq",
      c.id,
    );
  if (c.action === "artifacts")
    return rows(
      "SELECT id,kind,filename,bytes,digest,certificate,expires FROM android_artifacts WHERE build=$1 AND deleted IS NULL AND expires>now()",
      c.id,
    );
  if (c.action === "cancel") {
    const [row] = await rows(
      "UPDATE android_builds SET status=CASE status WHEN 'QUEUED' THEN 'CANCELLED' ELSE 'CANCEL_REQUESTED' END WHERE id=$1 AND status IN ('QUEUED','RUNNING') RETURNING status",
      c.id,
    );
    if (!row) throw Error("Not cancellable");
    await audit(null, "build.cancel", c.id);
    return row;
  }
  studioEnvironment();
  if (c.action !== "request" && c.action !== "plan" && c.action !== "retry")
    throw Error();
  const spec =
    c.action === "retry"
      ? (
          await rows(
            "SELECT app,manifest,version FROM android_builds WHERE id=$1 AND status='FAILED'",
            c.id,
          )
        )[0]
      : null;
  if (c.action === "retry" && !spec) throw Error("Not retryable");
  const app = c.action === "retry" ? spec.app : c.app;
  const proposal = c.action === "retry" ? spec.manifest : c;
  const [a] = await rows(
    "SELECT * FROM mobile_applications WHERE id=$1 AND platform='ANDROID' AND channel='PRODUCTION' AND audience='CUSTOMER' AND status='ACTIVE' AND NOT maintenance FOR UPDATE",
    app,
  );
  if (!a) throw Error("Unavailable");
  if (c.action !== "plan") {
    const [prior] = await rows(
      "SELECT id,app,status,manifest FROM android_builds WHERE actor=$1 AND request_key=$2",
      actor,
      c.key,
    );
    if (prior) {
      if (
        prior.app !== app ||
        (spec && prior.manifest.versionCode !== spec.version + 1) ||
        prior.manifest.versionName !== proposal.versionName ||
        prior.manifest.secondary !== proposal.secondary ||
        String(prior.manifest.outputs) !== String(proposal.outputs)
      )
        throw Error("Key conflict");
      return { id: prior.id, status: prior.status };
    }
  }
  const s = await liveStore(db, a.store_id);
  const [asset] = await rows(
    "SELECT logo FROM stores WHERE id=$1 AND brand_revision=$2 FOR SHARE",
    s.id,
    s.brand_revision,
  );
  const [r] = await rows(
    "SELECT * FROM mobile_configuration_revisions WHERE application_id=$1 AND status='PUBLISHED' AND branding_revision=$2 AND schema_version IN (1,2)",
    app,
    s.brand_revision,
  );
  if (!asset || !r || s.hostname !== s.slug + "." + studioEnvironment())
    throw Error("Publish current branding first");
  const [studio] = await rows(
    `SELECT p.published->>'background' background,i.data launcher,t.data splash FROM studio_projects p
 LEFT JOIN studio_assets i ON i.project=p.id AND i.id::text=p.published->>'launcher'
 LEFT JOIN studio_assets t ON t.project=p.id AND t.id::text=p.published->>'splash'
 WHERE p.app=$1 AND p.published IS NOT NULL`,
    app,
  );
  const splash = studio
    ? studio.splash
    : (await rows("SELECT splash FROM factory_jobs WHERE app=$1", app))[0]
        ?.splash;
  const artwork =
    (studio ? studio.launcher : asset.logo) ?? (await monogram(a.display_name));
  const [last] = await rows(
    "SELECT max(version) AS code FROM android_builds WHERE app=$1",
    app,
  );
  // The application row is locked. A replay already returned the original
  // request above. A fresh key cannot resurrect a superseded failed job.
  if (spec && last.code !== spec.version) throw Error("Build superseded");
  const [success] = await rows(
    "SELECT manifest FROM android_builds WHERE app=$1 AND status='SUCCEEDED' ORDER BY version DESC LIMIT 1",
    app,
  );
  const source = process.env.BUILD_COMMIT!;
  const pin = await resolveSigner(app, a.identifier, db);
  if (success?.manifest.signing && !pin) throw Error("Missing signing profile");
  if (
    pin &&
    (
      await rows(
        "SELECT 1 FROM android_artifacts f JOIN android_builds b ON b.id=f.build WHERE b.app=$1 AND f.certificate<>$2",
        app,
        pin.certificate,
      )
    ).length
  )
    throw Error("Signer changed");
  const m = validate(
    {
      schemaVersion: 1,
      buildId: randomUUID(),
      appId: app,
      storeId: s.id,
      slug: s.slug,
      domain: hosted() ? s.hostname : s.slug + ".zaysine.online",
      package: a.identifier,
      installation: a.identifier + ".preview",
      name: a.display_name,
      engine: "2.0.0",
      source,
      profile: "DEVELOPMENT",
      ...(hosted() ? { origin: "https://" + studioEnvironment() } : {}),
      ...(pin ? { signing: pin } : {}),
      channel: "PREVIEW",
      versionCode: Math.max(
        a.latest_build === 1 ? 1 : a.latest_build + 1,
        last.code + 1,
      ),
      versionName: proposal.versionName,
      outputs: proposal.outputs,
      icon: sha(artwork),
      ...(studio ? { background: studio.background } : {}),
      ...(splash ? { splash: sha(splash) } : {}),
      primary: s.accent,
      secondary: proposal.secondary,
      locale: s.locale,
      template: templateOf(r.layout),
      revision: r.revision,
      brandingRevision: s.brand_revision,
    },
    source,
  );
  const previous = success?.manifest;
  const plan = decision(
    m,
    studio && previous && !previous.background
      ? { ...previous, background: previous.primary }
      : previous,
  );
  if (c.action === "plan") return { ...plan, manifest: m };
  if (plan.action === "IDENTITY_CHANGE_REQUIRES_REVIEW")
    throw Error("Review required");
  if (
    (
      await rows(
        "SELECT 1 FROM android_builds WHERE app=$1 AND status IN ('QUEUED','RUNNING','VERIFYING','UPLOADING','CANCEL_REQUESTED')",
        app,
      )
    ).length
  )
    throw Error("Build in progress");
  const backend = z
    .enum(["local", "github"])
    .parse(process.env.BUILD_PROVIDER ?? "local");
  const mode =
    process.env.BUILD_FIXTURES_ONLY === "true" ? "fixture" : "private";
  if (
    backend === "github" &&
    (!process.env.BUILD_REF || !process.env.BUILD_GITHUB_TOKEN)
  )
    throw Error("Provider unavailable");
  await rows("SELECT pg_advisory_xact_lock(742907)");
  if (
    (
      await rows(
        "SELECT pause_builds FROM operations_policy ORDER BY revision DESC LIMIT 1",
      )
    )[0]?.pause_builds
  )
    throw Error("Builds paused");
  const [usage] = await rows(
    `SELECT count(*)::int AS total,bool_or(app=$1 AND created>now()-$2*interval '1 second' AND status NOT IN ('FAILED','CANCELLED')) AS cooling FROM android_builds WHERE created>now()-interval '1 day'`,
    app,
    z.coerce
      .number()
      .int()
      .min(0)
      .max(86400)
      .parse(process.env.BUILD_COOLDOWN_SECONDS ?? 0),
  );
  if (
    usage.cooling ||
    usage.total >=
      z.coerce
        .number()
        .positive()
        .parse(process.env.BUILD_DAILY_LIMIT ?? 100)
  )
    throw Error("Usage limit");
  await rows(
    "INSERT INTO android_builds(id,app,actor,request_key,version,manifest,digest,fingerprint,asset,splash,provider,dispatch_mode) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",
    m.buildId,
    app,
    actor,
    c.key,
    m.versionCode,
    m,
    sha(JSON.stringify(m)),
    fingerprint(m),
    artwork,
    splash ?? null,
    backend,
    mode,
  );
  await audit(s.id, "build.request", m.buildId);
  return { id: m.buildId, status: "QUEUED" };
}
