import { query, pool } from "../lib/db";
import { create, control } from "../lib/factory/service";
import { accept } from "../lib/commerce/invitations";
import { advance } from "../lib/factory/worker";
import { randomUUID, randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { resolveSigner } from "../lib/factory/registry";
const e = process.env;
assert(
  e.GITHUB_ACTIONS === "true" &&
    e.BUILD_GITHUB_TOKEN === "fixture" &&
    e.DATABASE_URL === "postgres://postgres@127.0.0.1:5494/zaysine_staging" &&
    e.FACTORY_ENABLED === "true",
);
const [admin] = await query(
  "select id from users where email='operator@staging.invalid'",
);
const [buyer] = await query(
  "select id from users where email='buyer@staging.invalid'",
);
const spec = {
  name: "Fixture",
  display: "Fixture",
  locale: "en",
  template: "boutique.v1",
  category: "fashion",
  email: "buyer@staging.invalid",
  primary: "#136652",
  secondary: "#edf5ef",
  mall: false,
  pickup: true,
  existing: false,
};
async function onboard(i: number) {
  const key = randomUUID(),
    input = { ...spec, slug: "factoryshop" + i };
  const [one, two] = await Promise.all([
    create(admin.id, key, input),
    create(admin.id, key, input),
  ]);
  const link = one.link || two.link;
  assert(link);
  const secret = link.split("#")[1];
  await assert.rejects(accept(admin.id, secret, true));
  await accept(buyer.id, secret, true);
  await assert.rejects(accept(buyer.id, secret, true));
  return key;
}
try {
  e.FACTORY_KEY_FILE = e.RUNNER_TEMP + "/load-key";
  await writeFile(e.FACTORY_KEY_FILE, randomBytes(32), { mode: 0o600 });
  const start = Date.now();
  const expired = await create(admin.id, randomUUID(), {
    ...spec,
    slug: "expireme",
  });
  await query(
    "UPDATE merchant_invites SET expires_at=now()-interval '1 minute' WHERE application=$1",
    [expired.id],
  );
  await assert.rejects(accept(buyer.id, expired.link!.split("#")[1], true));
  const newLink = await control(admin.id, expired.id, "invite");
  await control(admin.id, expired.id, "cancel");
  await assert.rejects(accept(buyer.id, newLink.link!.split("#")[1], true));
  const existing = await create(admin.id, randomUUID(), {
    ...spec,
    existing: true,
    slug: "novatech",
    email: "novatech@staging.invalid",
  });
  await advance();
  const [same] = await query(
    "SELECT FROM factory_jobs j JOIN mobile_applications m ON m.id=j.app AND m.store_id=j.store WHERE j.id=$1 AND m.identifier='online.zaysine.shops.novatech'",
    [existing.id],
  );
  assert(same);
  await control(admin.id, existing.id, "cancel");
  const first = await onboard(0);
  await query(
    "UPDATE factory_jobs SET until_at=now()-interval '1 minute',lease=gen_random_uuid() WHERE id=$1",
    [first],
  );
  await advance();
  await advance();
  const key = e.FACTORY_KEY_FILE;
  e.FACTORY_KEY_FILE = key + ".absent";
  await advance();
  assert.equal(
    (await query("SELECT failure FROM factory_jobs WHERE id=$1", [first]))[0]
      .failure,
    "SIGNING",
  );
  e.FACTORY_KEY_FILE = key;
  await control(admin.id, first, "retry");
  for (let i = 1; i < 100; i += 5)
    await Promise.all(
      Array.from({ length: Math.min(5, 100 - i) }, (_, n) => onboard(i + n)),
    );
  console.log("100 invitation claims ms", Date.now() - start);
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (await advance()) {}
    }),
  );
  const [row] = await query(
    `SELECT count(distinct j.app)::int apps,count(distinct s.id)::int stores,count(distinct b.id)::int queued,count(distinct k.certificate)::int pins FROM factory_jobs j JOIN stores s ON s.id=j.store JOIN factory_signers k ON k.app=j.app AND k.store=s.id JOIN android_builds b ON b.app=k.app AND b.id=j.build WHERE j.state='BUILDING' AND b.status='QUEUED' AND b.manifest->>'storeId'=s.id::text AND b.manifest->>'package'=k.package AND b.manifest->'signing'->>'certificate'=k.certificate`,
  );
  console.log(row, "elapsed ms", Date.now() - start);
  console.log(
    await query("select state,failure,count(*) from factory_jobs group by 1,2"),
  );
  assert.deepEqual(row, { apps: 100, stores: 100, queued: 100, pins: 100 });
  const [job] = await query("select * from factory_jobs where id=$1", [first]);
  await control(admin.id, first, "disable");
  await assert.rejects(
    resolveSigner(job.app, "online.zaysine.shops." + job.slug),
  );
  await control(admin.id, first, "resume");
  await control(admin.id, first, "cancel");
  assert.equal(
    (
      await query("select status from android_builds where id=$1", [job.build])
    )[0].status,
    "CANCELLED",
  );
} finally {
  await pool.end();
}
