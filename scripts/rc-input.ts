import { developmentOnly } from "../lib/commerce/development";
import { pool, query } from "../lib/db";
import { generate, validate, sha } from "../lib/builds/manifest";
import { isAbsolute, join } from "node:path";
import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
developmentOnly();
const root = process.env.RC_DIRECTORY!;
assert(isAbsolute(root) && !root.startsWith(process.cwd()));
try {
  for (const slug of ["goldenrose", "novatech"]) {
    const [row] = await query(
      `SELECT b.* FROM android_builds b JOIN mobile_applications a ON b.app=a.id
 JOIN stores s ON s.id=a.store_id JOIN mobile_configuration_revisions c ON c.application_id=a.id AND c.status='PUBLISHED'
 WHERE s.slug=$1 AND s.status='ACTIVE' AND a.status='ACTIVE' AND NOT a.maintenance AND a.audience='CUSTOMER'
 AND a.platform='ANDROID' AND a.channel='PRODUCTION' AND a.identifier=b.manifest->>'package'
 AND a.id::text=b.manifest->>'appId' AND s.id::text=b.manifest->>'storeId' AND c.revision::text=b.manifest->>'revision'
 AND s.brand_revision::text=b.manifest->>'brandingRevision' ORDER BY b.version DESC LIMIT 1`,
      [slug],
    );
    assert(row, "Current fixture build required");
    const input = validate(row.manifest, row.manifest.source);
    assert.equal(sha(JSON.stringify(input)), row.digest);
    assert.equal(input.slug, slug);
    const dir = join(root, slug);
    await generate(
      {
        ...input,
        versionCode: 14,
        versionName: "1.0.0",
        signing: undefined,
        origin: undefined,
      },
      input.source,
      row.asset,
      dir,
      row.splash,
    );
    await writeFile(
      join(dir, "binding.json"),
      JSON.stringify({
        app: input.appId,
        store: input.storeId,
        package: input.package,
        slug,
        previous: row.version,
      }),
      { flag: "wx", mode: 0o600 },
    );
  }
} finally {
  await pool.end();
}
