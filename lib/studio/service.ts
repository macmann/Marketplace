import { randomBytes, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import sharp from "sharp";
import { identity } from "../commerce/applications";
import { transaction } from "../commerce/stores";
import { current, logo } from "../commerce/profile";
import { liveStore, templateOf } from "../mobile/configuration";
import { mobileCommand } from "../mobile/operator";
import { buildCommand } from "../builds/service";
import { outputs, sha } from "../builds/manifest";
import { storage } from "../builds/storage";
import { renderBrand, inspectSource } from "./artwork";
import { design, defaults, roles, transform, type Design } from "./design";
import { query } from "../db";
import { signing } from "../builds/signing";
import { resolveSigner } from "../factory/registry";
import { studioEnvironment, hosted } from "../builds/environment";
import type { PoolClient } from "pg";

export class StudioError extends Error {}
const id = z.uuid();
const revision = { id, revision: z.int().positive() };
const commands = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("overview"), build: id.optional() }),
  z.strictObject({ action: z.literal("older"), before: id }),
  z.strictObject({ action: z.literal("start"), store: id }),
  z.strictObject({
    action: z.literal("demo"),
    key: id,
    name: design.shape.name,
  }),
  z.strictObject({ action: z.literal("open"), id }),
  z.strictObject({
    action: z.literal("save"),
    ...revision,
    step: z.int().min(1).max(7),
    design,
  }),
  z.strictObject({
    action: z.enum(["restore"]),
    ...revision,
    target: z.int().positive(),
  }),
  z.strictObject({
    action: z.enum(["share", "revoke", "archive", "convert", "publish"]),
    ...revision,
  }),
  z.strictObject({ action: z.literal("plan"), ...revision, outputs }),
  z.strictObject({
    action: z.literal("build"),
    ...revision,
    outputs,
    key: id,
    confirmed: z.literal(true),
  }),
  z.strictObject({
    action: z.literal("derive"),
    ...revision,
    source: id,
    edit: transform,
  }),
  z.strictObject({ action: z.literal("upload"), ...revision }),
  z.strictObject({ action: z.literal("asset"), id, asset: id }),
]);
type Audit = Parameters<Parameters<typeof transaction>[1]>[1];
export function capabilities(role: string) {
  return role === "ADMIN"
    ? [
        "read",
        "create",
        "design",
        "publish",
        "build",
        "cancel",
        "download",
        "demo",
        "settings",
      ]
    : [];
}
async function buildPage(
  db: PoolClient,
  before: string | null,
  selected?: string,
) {
  return (
    await db.query(
      `SELECT b.id,b.app,b.status,b.provider,b.failure,b.created,b.updated,b.version,b.manifest->>'name' name,b.manifest->'outputs' outputs,b.manifest->>'versionName' version_name,u.name actor,s.display_name merchant,
 (SELECT count(*)::int FROM android_artifacts f WHERE f.build=b.id AND f.expires>now() AND f.deleted IS NULL) available
 FROM android_builds b JOIN users u ON u.id=b.actor JOIN mobile_applications a ON a.id=b.app JOIN stores s ON s.id=a.store_id
 WHERE ($1::uuid IS NULL OR (b.created,b.id)<(SELECT created,id FROM android_builds WHERE id=$1))
 ORDER BY (b.id=$2::uuid) DESC,b.created DESC,b.id DESC LIMIT 200`,
      [before, selected],
    )
  ).rows;
}
async function overview(db: PoolClient, actor: string, selected?: string) {
  const stores = (
    await db.query(`SELECT s.id,s.slug,s.display_name,s.status,s.public_info->>'category' category,s.public_info->>'address' address,
 d.hostname, s.logo IS NOT NULL has_logo,s.brand_revision,
 EXISTS(SELECT FROM store_memberships m JOIN users u ON u.id=m.user_id WHERE m.store_id=s.id AND m.role='OWNER' AND m.status='ACTIVE' AND NOT u.suspended AND u.deleted_at IS NULL) owned,
 a.id app,a.status app_status,a.display_name app_name,a.identifier,a.latest_build,a.maintenance,p.id project,p.updated,p.design->>'name' draft_name,
 COALESCE(p.design->>'template',(r.layout->>'templateId')||'.v1') template,r.revision,p.design IS DISTINCT FROM p.published dirty,
 COALESCE(p.design->>'primary',s.accent) color,p.design->>'launcher' icon
 FROM stores s LEFT JOIN store_domains d ON d.store_id=s.id AND d.is_primary AND d.active AND d.verified_at IS NOT NULL
 LEFT JOIN mobile_applications a ON a.store_id=s.id AND a.audience='CUSTOMER' AND a.platform='ANDROID' AND a.channel='PRODUCTION' AND a.identifier='online.zaysine.shops.'||s.slug
 LEFT JOIN mobile_configuration_revisions r ON r.application_id=a.id AND r.status='PUBLISHED'
 LEFT JOIN studio_projects p ON p.store=s.id ORDER BY p.updated DESC NULLS LAST,a.updated_at DESC NULLS LAST,s.display_name`)
  ).rows;
  const demos = (
    await db.query(
      "SELECT id,design,created,updated,expires,revoked,onboarding FROM studio_projects WHERE owner=$1 AND store IS NULL ORDER BY updated DESC",
      [actor],
    )
  ).rows;
  const builds = await buildPage(db, null, selected);
  const [usage] = (
    await db.query(`SELECT (SELECT count(*) FROM android_builds WHERE created>=date_trunc('month',now())) AS month,
 count(*) FILTER(WHERE expires>now()) available,coalesce(sum(bytes),0) bytes,count(*) FILTER(WHERE expires BETWEEN now() AND now()+interval '72 hours') expiring FROM android_artifacts WHERE deleted IS NULL`)
  ).rows;
  let ready = true;
  try {
    studioEnvironment();
    storage();
  } catch {
    ready = false;
  }
  const e = process.env,
    provider = e.BUILD_PROVIDER ?? "local";
  return {
    stores,
    demos,
    builds,
    usage,
    settings: {
      checkedAt: new Date().toISOString(),
      signing: (() => {
        try {
          if (hosted()) return "MERCHANT_PREVIEW";
          return signing()?.profile ?? "EPHEMERAL_DEVELOPMENT";
        } catch {
          return "UNAVAILABLE";
        }
      })(),
      source: /^[a-f0-9]{40}$/.test(e.BUILD_COMMIT ?? ""),
      github:
        !!e.BUILD_GITHUB_TOKEN &&
        ["wl-07.1", "wl-07", "main"].includes(e.BUILD_REF ?? ""),
      storageReady: ready,
      provider,
      ready:
        ready &&
        !!e.BUILD_COMMIT &&
        (provider === "local" ||
          (provider === "github" && !!e.BUILD_REF && !!e.BUILD_GITHUB_TOKEN)),
      storage: e.BUILD_STORAGE ?? "local",
      limit: e.BUILD_DAILY_LIMIT ?? 100,
      concurrency: e.BUILD_CONCURRENCY ?? 2,
      cooldown: e.BUILD_COOLDOWN_SECONDS ?? 0,
      fixture: e.BUILD_FIXTURES_ONLY === "true",
      apkDays: e.BUILD_APK_DAYS ?? 30,
      aabDays: e.BUILD_AAB_DAYS ?? 30,
    },
  };
}
async function put(db: PoolClient, project: string, bytes: Buffer) {
  const [asset] = (
    await db.query(
      "INSERT INTO studio_assets(project,digest,data) VALUES($1,$2,$3) ON CONFLICT(project,digest) DO UPDATE SET digest=excluded.digest RETURNING id",
      [project, sha(bytes), bytes],
    )
  ).rows;
  return asset.id as string;
}
async function getAsset(db: PoolClient, project: string, key: string) {
  const [asset] = (
    await db.query(
      "SELECT data,digest FROM studio_assets WHERE project=$1 AND id=$2",
      [project, key],
    )
  ).rows;
  if (!asset || asset.digest !== sha(asset.data))
    throw new StudioError("asset");
  return asset.data as Buffer;
}
async function eligible(db: PoolClient, store: string) {
  const s = await liveStore(db, store);
  if (
    !/^[a-z][a-z0-9]{1,62}$/.test(s.slug) ||
    s.hostname !== s.slug + "." + studioEnvironment()
  )
    throw new StudioError("domain");
  return s;
}
async function createProject(
  db: PoolClient,
  actor: string,
  store: string | null,
  name: string,
  key: string,
  audit: Audit,
) {
  let base = 0,
    app = null,
    brand = 0,
    art: Buffer | null = null,
    splash: Buffer | null = null,
    launcher: Buffer | null = null;
  const d: Design = {
    name,
    template: "boutique.v1",
    locale: "en",
    primary: "#9d315f",
    secondary: "#fff5f5",
    background: "#9d315f",
    logo: null,
    launcher: null,
    splash: null,
    sections: defaults("boutique.v1"),
    catalogue: "Fashion",
    versionName: "1.0.0",
  };
  if (store) {
    await db.query("SELECT id FROM stores WHERE id=$1 FOR UPDATE", [store]);
    const s = await eligible(db, store);
    const [old] = (
      await db.query("SELECT id FROM studio_projects WHERE store=$1", [store])
    ).rows;
    if (old) return old.id;
    const [a] = (
      await db.query(
        `SELECT a.*,r.layout,r.revision FROM mobile_applications a LEFT JOIN mobile_configuration_revisions r ON r.application_id=a.id AND r.status='PUBLISHED' WHERE a.identifier=$1 AND a.platform='ANDROID'`,
        ["online.zaysine.shops." + s.slug],
      )
    ).rows;
    if (
      a &&
      (a.store_id !== store ||
        a.maintenance ||
        !["DRAFT", "ACTIVE"].includes(a.status))
    )
      throw new StudioError("unavailable");
    app = a?.id ?? null;
    base = a?.revision ?? 0;
    brand = s.brand_revision;
    const [last] = (
      await db.query(
        "SELECT asset,splash,manifest FROM android_builds WHERE app=$1 AND status='SUCCEEDED' ORDER BY version DESC LIMIT 1",
        [app],
      )
    ).rows;
    d.name = a?.display_name ?? s.display_name.slice(0, 48);
    d.locale = s.locale as Design["locale"];
    d.primary = s.accent;
    d.secondary = current(s).secondary;
    d.background =
      last?.manifest.background ?? last?.manifest.primary ?? d.primary;
    d.template = a?.layout ? templateOf(a.layout) : d.template;
    d.sections = a?.layout?.composition ?? defaults(d.template);
    d.catalogue =
      d.template === "catalog.v1"
        ? "Electronics"
        : d.template === "luxe.v1"
          ? "Beauty"
          : d.template === "market.v1"
            ? "Groceries"
            : "Fashion";
    d.versionName = last?.manifest.versionName ?? "1.0.0";
    art = (await db.query("SELECT logo FROM stores WHERE id=$1", [store]))
      .rows[0].logo;
    launcher = last?.asset ?? art;
    splash = last?.splash ?? null;
  } else {
    const [existing] = (
      await db.query(
        "SELECT id FROM studio_projects WHERE owner=$1 AND id=$2 AND store IS NULL",
        [actor, key],
      )
    ).rows;
    if (existing) return existing.id;
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [actor]);
    const [usage] = (
      await db.query(
        "SELECT count(*)::int total FROM studio_projects WHERE owner=$1 AND store IS NULL AND created>now()-interval '1 day'",
        [actor],
      )
    ).rows;
    if (usage.total >= Number(process.env.STUDIO_DEMO_LIMIT ?? 30))
      throw new StudioError("limit");
  }
  await db.query(
    "INSERT INTO studio_projects(id,owner,store,app,design,base,brand,expires) VALUES($1,$2,$3,$4,$5,$6,$7,CASE WHEN $3::uuid IS NULL THEN now()+interval '14 days' END)",
    [key, actor, store, app, d, base, brand],
  );
  if (art) d.logo = await put(db, key, art);
  if (splash) d.splash = await put(db, key, splash);
  if (launcher) d.launcher = await put(db, key, launcher);
  await db.query(
    "UPDATE studio_projects SET design=$2,published=CASE WHEN base>0 THEN $2::jsonb END WHERE id=$1",
    [key, d],
  );
  await db.query(
    "INSERT INTO studio_history(project,revision,design,actor) VALUES($1,1,$2,$3)",
    [key, d, actor],
  );
  await audit(store, store ? "studio.create" : "studio.demo", key);
  return key;
}
async function publication(
  db: PoolClient,
  actor: string,
  p: Record<string, any>,
  audit: Audit,
) {
  const d = design.parse(p.design);
  await db.query("SELECT id FROM stores WHERE id=$1 FOR UPDATE", [p.store]);
  const store = await eligible(db, p.store);
  if (store.brand_revision !== p.brand) throw new StudioError("stale");
  const command = (input: object) => mobileCommand(actor, input, db, audit);
  let app = p.app;
  if (!app)
    app = (
      await command({
        action: "register",
        audience: "CUSTOMER",
        platform: "ANDROID",
        channel: "PRODUCTION",
        identifier: "online.zaysine.shops." + store.slug,
        storeId: p.store,
        name: d.name,
      })
    ).id;
  const [a] = (
    await db.query(
      `SELECT * FROM mobile_applications WHERE id=$1 AND store_id=$2 AND NOT maintenance AND status IN ('DRAFT','ACTIVE') FOR UPDATE`,
      [app, p.store],
    )
  ).rows;
  if (!a || a.display_name !== d.name) throw new StudioError("identity");
  const [r] = (
    await db.query(
      "SELECT revision FROM mobile_configuration_revisions WHERE application_id=$1 AND status='PUBLISHED'",
      [app],
    )
  ).rows;
  if ((r?.revision ?? 0) !== p.base) throw new StudioError("stale");
  if (p.base && isDeepStrictEqual(p.published, d)) return app;
  const [updated] = (
    await db.query(
      `UPDATE stores SET accent=$2,locale=$3,public_info=public_info||jsonb_build_object('secondary',$4::text),logo=$5,brand_revision=brand_revision+1,updated_at=now() WHERE id=$1 RETURNING brand_revision`,
      [
        p.store,
        d.primary,
        d.locale,
        d.secondary,
        d.logo ? await getAsset(db, p.id, d.logo) : null,
      ],
    )
  ).rows;
  const draft = await command({
    action: "draft",
    id: app,
    template: d.template,
    composition: d.sections,
  });
  if (!("revision" in draft)) throw Error();
  await command({ action: "publish", id: app, revision: draft.revision });
  if (a.status === "DRAFT")
    await command({ action: "status", id: app, status: "ACTIVE" });
  await db.query(
    "UPDATE studio_projects SET published=design,app=$2,base=$3,brand=$4,updated=now() WHERE id=$1",
    [p.id, app, draft.revision, updated.brand_revision],
  );
  await audit(p.store, "studio.publish", p.id, { revision: p.revision });
  return app;
}
export async function studio(actor: string, input: unknown, file?: File) {
  const c = commands.parse(input);
  return transaction(actor, async (db, audit) => {
    const user = await identity(db, actor, true);
    if (!capabilities(user.role).includes("read"))
      throw new StudioError("denied");
    if (c.action === "overview") return overview(db, actor, c.build);
    if (c.action === "older") return buildPage(db, c.before);
    studioEnvironment();
    const key =
      c.action === "start"
        ? await createProject(db, actor, c.store, "", randomUUID(), audit)
        : c.action === "demo"
          ? await createProject(db, actor, null, c.name, c.key, audit)
          : c.id;
    const [p] = (
      await db.query(
        `SELECT p.*,s.slug,s.display_name merchant,s.logo IS NOT NULL has_logo,a.status,a.maintenance FROM studio_projects p LEFT JOIN stores s ON s.id=p.store LEFT JOIN mobile_applications a ON a.id=p.app
 WHERE p.id=$1 AND (p.store IS NOT NULL OR p.owner=$2) AND p.revoked IS NULL AND (p.expires IS NULL OR p.expires>now()) FOR UPDATE OF p`,
        [key, actor],
      )
    ).rows;
    if (!p) throw new StudioError("unavailable");
    if (p.store) {
      await eligible(db, p.store);
      if (p.app && (p.maintenance || !["DRAFT", "ACTIVE"].includes(p.status)))
        throw new StudioError("unavailable");
    }
    if (c.action === "asset") return getAsset(db, key, c.asset);
    const read = async () => ({
      library: (
        await db.query(
          "SELECT id FROM studio_assets WHERE project=$1 AND (id IN (SELECT source FROM studio_originals WHERE project=$1) OR id IN (SELECT (design->>k)::uuid FROM studio_history CROSS JOIN unnest(ARRAY['master','logo']) k WHERE project=$1)) ORDER BY created DESC LIMIT 24",
          [key],
        )
      ).rows.map((a) => a.id),
      ...p,
      history: (
        await db.query(
          "SELECT revision,created,design->>'template' template,design FROM studio_history WHERE project=$1 ORDER BY revision DESC LIMIT 30",
          [key],
        )
      ).rows,
      share: (
        await db.query(
          "SELECT expires FROM studio_shares WHERE project=$1 AND expires>now()",
          [key],
        )
      ).rows[0]?.expires,
    });
    if (c.action === "open" || c.action === "start" || c.action === "demo")
      return read();
    if (p.revision !== c.revision) throw new StudioError("conflict");
    if (c.action === "derive") {
      const [usage] = (
        await db.query(
          "SELECT count(*)::int total FROM studio_assets WHERE project=$1",
          [key],
        )
      ).rows;
      const previous = (
        await db.query(
          "SELECT purpose,asset FROM studio_renditions WHERE project=$1 AND source=$2 AND transform=$3",
          [key, c.source, c.edit],
        )
      ).rows;
      if (previous.length === roles.length)
        return Object.fromEntries(previous.map((r) => [r.purpose, r.asset]));
      if (usage.total > 250) throw new StudioError("limit");
      const source = await getAsset(db, key, c.source);
      const images = await renderBrand(source, c.edit);
      const assets: Partial<Record<(typeof roles)[number], string>> = {};
      for (const field of roles) {
        assets[field] = await put(db, key, images[field]);
        await db.query(
          "INSERT INTO studio_renditions(project,source,asset,purpose,transform) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
          [key, c.source, assets[field], field, c.edit],
        );
      }
      await audit(p.store, "studio.generate", key, { source: c.source });
      return assets;
    }
    if (c.action === "upload") {
      if (!file) throw new StudioError("image");
      const bytes = await logo(file).catch(() => {
        throw new StudioError("image");
      });
      const { width, height } = await sharp(bytes).metadata();
      if (
        Math.min(width, height) < 24 ||
        Math.max(width, height) < 64 ||
        bytes.length > 2000000
      )
        throw new StudioError("image");
      if (
        (
          await db.query(
            "SELECT count(*)::int total FROM studio_assets WHERE project=$1",
            [key],
          )
        ).rows[0].total >= 250
      )
        throw new StudioError("limit");
      const asset = await put(db, key, bytes);
      const original = Buffer.from(await file.arrayBuffer());
      const digest = sha(original);
      if (
        (
          await db.query(
            "SELECT 1 FROM studio_originals WHERE project=$1 AND digest=$2",
            [key, digest],
          )
        ).rowCount === 0
      ) {
        const [usage] = (
          await db.query(
            "SELECT count(*)::int total FROM studio_originals WHERE project=$1",
            [key],
          )
        ).rows;
        if (usage.total >= 64) throw new StudioError("limit");
        await db.query(
          "INSERT INTO studio_originals(project,source,digest,original) VALUES($1,$2,$3,$4)",
          [key, asset, digest, original],
        );
      }
      const palette = await inspectSource(bytes).catch(() => {
        throw new StudioError("image");
      });
      await audit(p.store, "studio.upload", key, { asset, width, height });
      return { asset, width, height, ...palette };
    }
    if (c.action === "save" || c.action === "restore") {
      const d =
        c.action === "save"
          ? c.design
          : design.parse(
              (
                await db.query(
                  "SELECT design FROM studio_history WHERE project=$1 AND revision=$2",
                  [key, c.target],
                )
              ).rows[0]?.design,
            );
      if (p.app && p.design.name !== d.name) throw new StudioError("identity");
      for (const k of new Set([d.master, ...roles.map((k) => d[k])]))
        if (k) await getAsset(db, key, k);
      for (const field of roles) {
        const value = d[field];
        if (!value) continue;
        const [guard] = (
          await db.query(
            `SELECT
          EXISTS(SELECT FROM studio_originals WHERE project=$1 AND source=$2) original,
          EXISTS(SELECT FROM studio_renditions WHERE project=$1 AND asset=$2 AND purpose=$3) derived,
          EXISTS(SELECT FROM studio_history WHERE project=$1 AND design->>$3=$2::uuid::text) prior`,
            [key, value, field],
          )
        ).rows;
        if (guard.original && !guard.derived && !guard.prior)
          throw new StudioError("asset");
        if (
          d.master &&
          d.edit &&
          !d.overrides?.includes(field) &&
          !guard.prior
        ) {
          if (
            !(
              await db.query(
                "SELECT FROM studio_renditions WHERE project=$1 AND source=$2 AND purpose=$3 AND transform=$4 AND asset=$5",
                [key, d.master, field, d.edit, value],
              )
            ).rowCount
          )
            throw new StudioError("asset");
        }
      }
      const next = p.revision + 1;
      await db.query(
        "UPDATE studio_projects SET design=$2,revision=$3,step=$4,updated=now() WHERE id=$1",
        [key, d, next, c.action === "save" ? c.step : p.step],
      );
      await db.query(
        "INSERT INTO studio_history(project,revision,design,actor) VALUES($1,$2,$3,$4)",
        [key, next, d, actor],
      );
      await audit(p.store, "studio." + c.action, key, { revision: next });
      return { revision: next };
    }
    if (!p.store) {
      if (c.action === "share") {
        const token = randomBytes(32).toString("base64url");
        const [link] = (
          await db.query(
            `INSERT INTO studio_shares(project,token_hash,design,expires) VALUES($1,$2,$3,least($4::timestamptz,now()+interval '24 hours')) ON CONFLICT(project) DO UPDATE SET token_hash=excluded.token_hash,design=excluded.design,expires=excluded.expires,created=now() RETURNING expires`,
            [key, sha(token), p.design, p.expires],
          )
        ).rows;
        await audit(null, "studio.share", key);
        return { token, expires: link.expires };
      }
      if (c.action === "revoke" || c.action === "archive") {
        await db.query("DELETE FROM studio_shares WHERE project=$1", [key]);
        if (c.action === "archive")
          await db.query(
            "UPDATE studio_projects SET revoked=now() WHERE id=$1",
            [key],
          );
        await audit(null, "studio." + c.action, key);
        return { ok: true };
      }
      if (c.action === "convert") {
        if (p.onboarding) return { onboarding: p.onboarding };
        const d = design.parse(p.design);
        const [out] = (
          await db.query(
            `INSERT INTO merchant_applications(method,creator,profile,logo) VALUES('ASSISTED',$1,$2,$3) RETURNING id`,
            [
              actor,
              {
                name: d.name,
                primary: d.primary,
                secondary: d.secondary,
                locale: d.locale,
              },
              d.logo ? await getAsset(db, key, d.logo) : null,
            ],
          )
        ).rows;
        await db.query("UPDATE studio_projects SET onboarding=$2 WHERE id=$1", [
          key,
          out.id,
        ]);
        await db.query("DELETE FROM studio_shares WHERE project=$1", [key]);
        await audit(null, "studio.convert", key, { application: out.id });
        return { onboarding: out.id };
      }
      throw new StudioError("demo");
    }
    if (c.action === "plan") await db.query("SAVEPOINT preview");
    if (c.action !== "plan" && c.action !== "build" && c.action !== "publish")
      throw new StudioError("denied");
    const app = await publication(db, actor, p, audit);
    if (c.action === "publish") return { app };
    if (!("outputs" in c)) throw new StudioError("denied");
    const data = {
      app,
      outputs: c.outputs,
      versionName: p.design.versionName,
      secondary: p.design.secondary,
    };
    if (c.action === "plan") {
      if (hosted()) {
        const pkg = "online.zaysine.shops." + p.slug;
        try {
          await resolveSigner(app, pkg, db);
        } catch {
          await db.query("ROLLBACK TO SAVEPOINT preview");
          return {
            action: "REGISTER_SIGNER",
            changedFields: [],
            manifest: { package: pkg },
          };
        }
      }
      const plan = await buildCommand(
        actor,
        { action: "plan", ...data },
        db,
        audit,
      );
      await db.query("ROLLBACK TO SAVEPOINT preview");
      return plan;
    }
    return buildCommand(
      actor,
      { action: "request", ...data, key: c.key },
      db,
      audit,
    );
  });
}

export async function shared(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw Error();
  const [snapshot] = await query(
    `SELECT s.design,s.expires,a.data FROM studio_shares s JOIN studio_projects p ON p.id=s.project
 LEFT JOIN studio_assets a ON a.project=p.id AND a.id::text=coalesce(s.design->>'header',s.design->>'logo')
 WHERE s.token_hash=$1 AND p.store IS NULL AND p.revoked IS NULL AND p.expires>now() AND s.expires>now()`,
    [sha(token)],
  );
  if (!snapshot) throw Error();
  const {
    name,
    primary,
    secondary,
    locale,
    template,
    catalogue,
    sections,
    background,
  } = design.parse(snapshot.design);
  return {
    name,
    primary,
    secondary,
    locale,
    template,
    catalogue,
    sections,
    background,
    logo: snapshot.data
      ? "data:image/webp;base64," + snapshot.data.toString("base64")
      : null,
  };
}
