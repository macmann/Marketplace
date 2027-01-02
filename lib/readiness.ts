import { config } from "./imports/schema";
import { Redis } from "ioredis";
import { redisSettings } from "./redis-config";
import { query } from "./db";
import { storage } from "./builds/storage";
import { hosted, registered, studioEnvironment } from "./builds/environment";
import { resolve } from "./commerce/stores";
import { sha } from "./builds/manifest";

export async function ping() {
  const client = new Redis({
    ...redisSettings().connection,
    lazyConnect: true,
    connectTimeout: 1500,
    commandTimeout: 1500,
    retryStrategy: () => null,
    maxRetriesPerRequest: 0,
  });
  client.on("error", () => {});
  try {
    await client.connect();
    return (await client.ping()) === "PONG";
  } finally {
    client.disconnect();
  }
}
export async function diagnostics() {
  const [s] = await query(`SELECT
 (SELECT max(name) FROM schema_migrations) schema,
 (SELECT last_seen FROM service_heartbeats WHERE name='android') android,
 (SELECT last_seen FROM service_heartbeats WHERE name='backup') backup,
 (SELECT count(*)::int FROM android_builds WHERE status='QUEUED') queued,
 (SELECT count(*) FROM android_artifacts WHERE deleted IS NULL AND expires<now()) overdue,
 (SELECT count(*) FROM android_builds WHERE status='FAILED' AND updated>now()-interval '24 hours') failed,
 (SELECT count(*) FROM order_images) evidence,
 (SELECT count(*) FROM shop_media) media,
 (SELECT settings FROM import_config) ai,
 (SELECT coalesce(sum(estimated),0) FROM import_usage WHERE created>=date_trunc('month',now())) spent,
 (SELECT count(*) FROM order_outbox WHERE status='queued') telegram,
 (SELECT count(*) FROM import_usage WHERE created>now()-interval '24 hours') imports,
 (SELECT hostname FROM store_domains d JOIN stores s ON d.store_id=s.id WHERE d.is_primary AND d.active AND s.status='ACTIVE' ORDER BY hostname LIMIT 1) hostname`);
  s.ai = config.safeParse(s.ai).data;
  const policy = await query(
    "SELECT * FROM operations_policy ORDER BY revision DESC LIMIT 5",
  );
  const [file] = await query(
    "SELECT backend,object_key,bytes FROM android_artifacts WHERE deleted IS NULL AND expires>now() ORDER BY expires DESC LIMIT 1",
  );
  const redis = await ping().catch(() => false);
  const artifact = file ? await storageSize(file).catch(() => false) : null;
  let studio = false;
  try {
    studioEnvironment();
    studio = true;
  } catch {}
  return {
    s,
    policy,
    redis,
    artifact,
    studio,
    route: s.hostname ? !!(await resolve(s.hostname)) : null,
  };
}
async function storageSize(file: Record<string, any>) {
  return (
    (await Promise.race([
      storage(file.backend).size(file.object_key),
      new Promise((resolve) => setTimeout(() => resolve(null), 3000)),
    ])) === file.bytes
  );
}
export const review = [
  "Merchant authorization",
  "Original features and differentiated catalogue",
  "Launcher artwork",
  "Phone screenshots",
  "Short and full descriptions",
  "Support contact",
  "Public privacy policy URL",
  "Data safety disclosure and SDK review",
  "Account deletion in app and web",
  "Current target API and testing requirements",
];
export async function release(id: string) {
  const [row] = await query<{
    id: string;
    identifier: string;
    merchant: string;
    version_name: string;
    version: number;
    build_status: string;
    failure: string;
    signing?: { profile: string; certificate: string };
    build: string;
    origin: string;
  }>(
    `SELECT a.id,a.identifier,a.display_name,s.display_name merchant,s.status store_status,a.status,r.revision,
 b.version,b.manifest->>'installation' installed,b.manifest->>'versionName' version_name,b.manifest->>'engine' engine,b.manifest->>'origin' origin,b.manifest->'signing' signing,b.created,b.updated,b.id build,b.status build_status,b.failure
 FROM mobile_applications a JOIN stores s ON s.id=a.store_id LEFT JOIN mobile_configuration_revisions r ON r.application_id=a.id AND r.status='PUBLISHED'
 LEFT JOIN LATERAL (SELECT * FROM android_builds WHERE app=a.id ORDER BY version DESC LIMIT 1)b ON true
 WHERE a.id=$1 AND a.platform='ANDROID' AND a.audience='CUSTOMER'`,
    [id],
  );
  if (!row) return;
  const artifacts = await query(
    "SELECT kind,bytes,digest,certificate,expires,deleted FROM android_artifacts WHERE build=$1",
    [row.build],
  );
  const history = await query(
    "SELECT id,version,status,created,updated,extract(epoch from updated-created)::int duration_seconds FROM android_builds WHERE app=$1 ORDER BY version DESC LIMIT 20",
    [id],
  );
  const [managed] = await query(
    "SELECT origin,package,suspended,expires FROM factory_signers WHERE app=$1",
    [id],
  );
  const profiles = [
    "MERCHANT_PREVIEW",
    "DIRECT_DISTRIBUTION_RELEASE",
    "PLAY_UPLOAD",
    "PLAY_APP_SIGNING_REFERENCE",
  ].map((profile) => {
    try {
      if (managed && profile === "MERCHANT_PREVIEW")
        return {
          profile,
          expires: managed.expires,
          registered:
            managed.expires.getTime() > Date.now() &&
            !managed.suspended &&
            managed.package === row.identifier &&
            managed.origin === process.env.APP_URL &&
            process.env.FACTORY_ENABLED === "true",
        };
      const p = registered(
        id,
        row.identifier,
        profile as Parameters<typeof registered>[2],
      );
      return { profile, expires: p.expires, registered: true };
    } catch {
      return { profile, registered: false };
    }
  });
  return {
    ...row,
    artifacts,
    history,
    profiles,
    channel: row.origin ? "Hosted preview" : "Development",
    hosted: hosted(),
    releaseReady: false,
    blockers: ["Production compilation disabled", "No verified release AAB"],
    review,
  };
}
export async function probe() {
  const client = storage(),
    key = "diagnostic/" + crypto.randomUUID() + ".apk",
    bytes = Buffer.from(crypto.randomUUID());
  await client.put(key, bytes);
  try {
    return (
      (await client.size(key)) === bytes.length &&
      sha(await client.get(key)) === sha(bytes)
    );
  } finally {
    await client.remove(key);
  }
}
