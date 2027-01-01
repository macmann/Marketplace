// Export public build inputs from a currently published staging binding.
import { pool, query } from "../lib/db";
import { generate, validate, sha } from "../lib/builds/manifest";
import { stagingOnly } from "../lib/staging";
import { writeFile, mkdir } from "node:fs/promises";
import { resolve, isAbsolute } from "node:path";
import assert from "node:assert/strict";
try {
  stagingOnly();
  const [slug, dir] = process.argv.slice(2);
  assert(
    isAbsolute(dir) &&
      !resolve(dir).startsWith(process.cwd() + "/") &&
      resolve(dir) !== process.cwd(),
  );
  const [row] = await query(
    `select a.id,a.identifier,a.latest_build,a.store_id,s.slug,b.manifest,b.digest,b.asset,b.splash
 from mobile_applications a left join stores s on s.id=a.store_id
 join mobile_configuration_revisions c on c.application_id=a.id and c.status='PUBLISHED'
 left join android_builds b on b.app=a.id and b.status='SUCCEEDED' and b.manifest->>'revision'=c.revision::text and b.manifest->>'brandingRevision'=s.brand_revision::text
 where a.status='ACTIVE' and not a.maintenance and a.platform='ANDROID' and a.channel='PRODUCTION' and
 (($1='merchant' and a.audience='MERCHANT' and a.identifier='online.zaysine.merchant') or ($1<>'merchant' and a.audience='CUSTOMER' and s.status='ACTIVE' and s.slug=$1))
 order by b.version desc limit 1`,
    [slug],
  );
  assert(row);
  await mkdir(dir, { mode: 0o700 });
  if (slug !== "merchant") {
    const m = validate(row.manifest, process.env.BUILD_COMMIT!);
    assert(
      m.origin === process.env.APP_URL &&
        m.slug === slug &&
        m.storeId === row.store_id &&
        m.appId === row.id &&
        m.package === row.identifier &&
        sha(JSON.stringify(m)) === row.digest,
    );
    await generate(
      { ...m, name: m.name.slice(0, 39) + " STAGING" },
      m.source,
      row.asset,
      dir,
      row.splash,
    );
    await writeFile(
      dir + "/manifest.json",
      JSON.stringify({ ...m, signing: undefined }),
    );
  }
  await writeFile(
    dir + "/binding.json",
    JSON.stringify({
      app: row.id,
      package: row.identifier + ".staging",
      store: row.manifest?.storeId,
      previous: Math.max(10, row.latest_build),
      source: process.env.BUILD_COMMIT,
    }),
  );
} finally {
  await pool.end();
}
