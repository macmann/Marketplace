import { monogram } from "./manifest";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { transaction } from "../commerce/stores";
import { identity } from "../commerce/applications";
import { developmentOnly } from "../commerce/development";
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
  const c = parsed.data;
  return transaction(actor, async (db, audit) => {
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
    developmentOnly();
    if (c.action !== "request" && c.action !== "plan" && c.action !== "retry")
      throw Error();
    const spec =
      c.action === "retry"
        ? (
            await rows(
              "SELECT app,manifest FROM android_builds WHERE id=$1 AND status='FAILED'",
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
    if (!asset || !r || s.hostname !== s.slug + ".localhost")
      throw Error("Publish current branding first");
    const artwork = asset.logo ?? (await monogram(a.display_name));
    const [last] = await rows(
      "SELECT max(version) AS code FROM android_builds WHERE app=$1",
      app,
    );
    const [success] = await rows(
      "SELECT manifest FROM android_builds WHERE app=$1 AND status='SUCCEEDED' ORDER BY version DESC LIMIT 1",
      app,
    );
    const source = process.env.BUILD_COMMIT!;
    const m = validate(
      {
        schemaVersion: 1,
        buildId: randomUUID(),
        appId: app,
        storeId: s.id,
        slug: s.slug,
        domain: s.slug + ".zaysine.online",
        package: a.identifier,
        installation: a.identifier + ".preview",
        name: a.display_name,
        engine: "2.0.0",
        source,
        profile: "DEVELOPMENT",
        channel: "PREVIEW",
        versionCode: Math.max(
          a.latest_build === 1 ? 1 : a.latest_build + 1,
          last.code + 1,
        ),
        versionName: proposal.versionName,
        outputs: proposal.outputs,
        icon: sha(artwork),
        primary: s.accent,
        secondary: proposal.secondary,
        locale: s.locale,
        template: templateOf(r.layout),
        revision: r.revision,
        brandingRevision: s.brand_revision,
      },
      source,
    );
    const plan = decision(m, success?.manifest);
    if (c.action === "plan") return { ...plan, manifest: m };
    if (plan.action === "IDENTITY_CHANGE_REQUIRES_REVIEW")
      throw Error("Review required");
    await rows(
      "INSERT INTO android_builds(id,app,actor,request_key,version,manifest,digest,fingerprint,asset) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",
      m.buildId,
      app,
      actor,
      c.key,
      m.versionCode,
      m,
      sha(JSON.stringify(m)),
      fingerprint(m),
      asset.logo,
    );
    await audit(s.id, "build.request", m.buildId);
    return { id: m.buildId, status: "QUEUED" };
  });
}
