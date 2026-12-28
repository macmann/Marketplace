import { isDeepStrictEqual } from "node:util";
import { pool } from "../db";
import type { Pool, PoolClient } from "pg";
import { classify } from "../commerce/host";
import {
  eligibleStore,
  authorizeStore,
  type Store,
  permissions,
} from "../commerce/stores";
import { current } from "../commerce/profile";
import { apiOrigin } from "./origin";
import {
  ApiError,
  check,
  publicStore,
  bootstrap,
  registry,
  versionOf,
  layout,
  templateKeys,
  type Hints,
} from "./contracts";
type DB = Pool | PoolClient;
export type App = Readonly<{
  id: string;
  platform: "ANDROID" | "IOS";
  channel: "PREVIEW" | "PRODUCTION";
  audience: "CUSTOMER" | "MERCHANT";
  store_id: string | null;
  identifier: string;
  display_name: string;
  status: string;
  maintenance: boolean;
  minimum_build: number;
  latest_build: number;
}>;
export async function identity(
  db: DB,
  id: string,
  build: number,
  lock = false,
) {
  const [a] = (
    await db.query<App>(
      "SELECT * FROM mobile_applications WHERE id=$1" +
        (lock ? " FOR SHARE" : ""),
      [id],
    )
  ).rows;
  check(a && a.channel === "PRODUCTION", "APPLICATION_UNAVAILABLE");
  check(a.status !== "RETIRED", "APPLICATION_RETIRED");
  check(a.status === "ACTIVE", "APPLICATION_UNAVAILABLE");
  check(!a.maintenance, "MAINTENANCE");
  if (a.store_id) {
    if (lock)
      await db.query("SELECT id FROM stores WHERE id=$1 FOR SHARE", [
        a.store_id,
      ]);
    await liveStore(db, a.store_id);
  }
  if (build < a.minimum_build)
    throw new ApiError("UPDATE_REQUIRED", {
      minimumBuild: a.minimum_build,
      latestBuild: a.latest_build,
    });
  return Object.freeze(a);
}
export async function liveStore(db: DB, id: string) {
  const [s] = (
    await db.query<
      Store & { public_info: object; brand_revision: number; has_logo: boolean }
    >(
      `SELECT s.id,s.slug,s.display_name,s.description,s.locale,s.currency,s.timezone,s.accent,s.status,s.public_info,s.brand_revision,(s.logo IS NOT NULL OR EXISTS (SELECT 1 FROM studio_projects p WHERE p.store=s.id AND p.brand=s.brand_revision AND p.published->>'header' IS NOT NULL)) has_logo,d.hostname ${eligibleStore} AND d.is_primary AND s.id=$1`,
      [id],
    )
  ).rows;
  check(s && classify(s.hostname).kind === "STOREFRONT", "STORE_UNAVAILABLE");
  return Object.freeze(s);
}
export async function storeData(id: string) {
  return storeDataFromRow(await liveStore(pool, id));
}
function storeDataFromRow(s: Awaited<ReturnType<typeof liveStore>>) {
  const id = s.id,
    p = current(s);
  return publicStore.parse({
    id: s.id,
    name: p.name,
    domain: s.hostname,
    currency: s.currency,
    timezone: s.timezone,
    description: p.description,
    category: p.category,
    region: p.region,
    township: p.township,
    address: p.address,
    phone: p.phone,
    email: p.email,
    defaultLocale: p.locale,
    branding: {
      primaryColor: p.primary,
      secondaryColor: p.secondary,
      brandingRevision: s.brand_revision,
      logoUrl: s.has_logo
        ? apiOrigin().origin +
          "/api/v1/stores/" +
          id +
          "/logo/" +
          s.brand_revision
        : null,
    },
  });
}
export async function logoBytes(id: string, revision: number) {
  const [row] = (
    await pool.query(
      `SELECT coalesce((SELECT i.data FROM studio_projects p JOIN studio_assets i ON i.project=p.id AND i.id::text=p.published->>'header' WHERE p.store=s.id AND p.brand=s.brand_revision),s.logo) logo,d.hostname ${eligibleStore} AND d.is_primary AND s.id=$1 AND s.brand_revision=$2`,
      [id, revision],
    )
  ).rows;
  check(row?.logo && classify(row.hostname).kind === "STOREFRONT", "NOT_FOUND");
  return row.logo as Buffer;
}
export function templateOf(value: unknown) {
  const result = layout.safeParse(value);
  check(result.success, "CONFIGURATION_UNAVAILABLE");
  const key = templateKeys.find((k) =>
    "composition" in result.data
      ? registry[k].layout.templateId === result.data.templateId
      : isDeepStrictEqual(registry[k].layout, result.data),
  );
  check(key && registry[key].enabled, "CONFIGURATION_UNAVAILABLE");
  return key;
}
export function compatible(h: Hints, version = 1) {
  const major = Number((h.engine || "1.0.0").split(".")[0]);
  const allowed = h.templates?.split(",") ?? ["boutique.v1", "catalog.v1"];
  const schemas = h.schemas?.split(",") ?? ["1"];
  return templateKeys.filter(
    (k) =>
      registry[k].enabled &&
      version >= registry[k].schema &&
      major >= version &&
      schemas.includes(String(version)) &&
      (allowed as readonly string[]).includes(k),
  );
}
export async function configuration(id: string, h: Hints) {
  const a = await identity(pool, id, h.build);
  check(!h.platform || h.platform === a.platform, "INVALID_REQUEST");
  const supported = compatible(h);
  const current = compatible(h, 2);
  check(supported.length || current.length, "CONFIGURATION_UNAVAILABLE");
  // Read the active revision and a previous presentation in one snapshot.
  const [r] = (
    await pool.query(
      `SELECT c.revision,c.layout,c.schema_version,previous.layout AS older,previous.revision AS older_revision
 FROM mobile_configuration_revisions c LEFT JOIN LATERAL (
 SELECT revision,layout FROM mobile_configuration_revisions WHERE application_id=c.application_id AND status='SUPERSEDED'
 AND ((schema_version=1 AND layout->>'templateId'=ANY($2::text[])) OR (schema_version=2 AND layout->>'templateId'=ANY($3::text[]))) AND layout->>'templateVersion'='1' ORDER BY revision DESC LIMIT 1
 ) previous ON true WHERE c.application_id=$1 AND c.status='PUBLISHED'`,
      [
        id,
        supported.map((k) => k.split(".")[0]),
        current.map((k) => k.split(".")[0]),
      ],
    )
  ).rows;
  check(r, "CONFIGURATION_UNAVAILABLE");
  const accepts = (value: unknown) =>
    (versionOf(value) === 2 ? current : supported).includes(templateOf(value));
  let chosen = r.layout,
    selection = "CURRENT",
    presentation = r.revision;
  if (r.schema_version !== versionOf(chosen) || !accepts(chosen)) {
    if (r.older && accepts(r.older)) {
      chosen = r.older;
      selection = "PREVIOUS";
      presentation = r.older_revision;
    } else {
      const fallback = registry["catalog.v1"].fallback;
      check(supported.includes(fallback), "CONFIGURATION_UNAVAILABLE");
      chosen = registry[fallback].layout;
      selection = "DEFAULT";
      presentation = null;
    }
  }
  // No historical contacts, logos, capabilities or domain bindings.
  const data = a.store_id ? await storeData(a.store_id) : null;
  const { branding, ...store } = data ?? {
    branding: {
      primaryColor: "#136652",
      secondaryColor: "#edf5ef",
      brandingRevision: 1,
      logoUrl: null,
    },
  };
  const defaultLocale = data?.defaultLocale || "en",
    recommended = h.build < a.latest_build;
  return bootstrap.parse({
    state: recommended ? "UPDATE_RECOMMENDED" : "READY",
    schemaVersion: versionOf(chosen),
    configurationRevision: r.revision,
    presentationRevision: presentation,
    selection,
    application: {
      id: a.id,
      type: a.audience,
      platform: a.platform,
      channel: a.channel,
      name: a.display_name,
      identifier: a.identifier,
    },
    store: data ? store : null,
    branding,
    layout: chosen,
    localization: {
      defaultLocale,
      selectedLocale: h.locale || defaultLocale,
      supportedLocales: ["en", "my"],
    },
    capabilities: {
      customerAccounts: a.audience === "CUSTOMER",
      merchantStores: a.audience === "MERCHANT",
      commercialCatalogue: false,
      shoppingCart: false,
      checkout: false,
      customerChat: false,
      pushNotifications: false,
    },
    compatibility: {
      minimumBuild: a.minimum_build,
      latestBuild: a.latest_build,
      updateRequired: false,
      updateRecommended: recommended,
    },
  });
}
export async function listStores(user: string) {
  const rows = (
    await pool.query(
      `SELECT x.id,x.name,x.domain,m.role FROM (SELECT s.id,s.display_name AS name,d.hostname AS domain ${eligibleStore} AND d.is_primary) x JOIN store_memberships m ON m.store_id=x.id WHERE m.status='ACTIVE' AND m.user_id=$1 ORDER BY x.id`,
      [user],
    )
  ).rows;
  return rows.filter((s) => classify(s.domain).kind === "STOREFRONT");
}
export async function merchantStore(
  user: string,
  id: string,
  onlyPermissions: boolean,
) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const store = await liveStore(db, id);
    const { m } = await authorizeStore(db, store, user, false);
    const result = onlyPermissions
      ? { storeId: id, role: m.role, permissions: permissions[m.role] }
      : storeDataFromRow(store);
    await db.query("COMMIT");
    return result;
  } catch (e) {
    await db.query("ROLLBACK");
    if (
      e instanceof ApiError ||
      (e instanceof Error && ["Denied", "denied"].includes(e.message))
    )
      throw new ApiError("MEMBERSHIP_REQUIRED");
    throw e;
  } finally {
    db.release();
  }
}
