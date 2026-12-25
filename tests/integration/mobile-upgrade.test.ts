import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
test("013 preserves populated marketplace and WL-02 records", async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  const dir = "scripts/migrations/",
    schema = "upgrade_" + randomUUID().replaceAll("-", "");
  try {
    await client.query("BEGIN");
    await client.query("CREATE SCHEMA " + schema);
    await client.query("SET LOCAL search_path=" + schema + ",public");
    for (const name of (await readdir(dir))
      .sort()
      .filter((n) => /^\d{3}_.*\.sql$/.test(n) && n < "013"))
      await client.query(await readFile(dir + name, "utf8"));
    await client.query(`
 INSERT INTO users(email,name) VALUES('upgrade@wl.invalid','Owner');
 INSERT INTO stores(slug,display_name,created_by,accent) SELECT 'upgrade','Original',id,'#124578' FROM users;
 INSERT INTO store_domains(store_id,hostname) SELECT id,'upgrade.localhost' FROM stores;
 INSERT INTO store_memberships(store_id,user_id,role,created_by) SELECT id,created_by,'OWNER',created_by FROM stores;
 INSERT INTO merchant_applications(method,creator,applicant,status,store_id) SELECT 'SELF',created_by,created_by,'APPROVED',id FROM stores;
 INSERT INTO store_brand_history(store_id,revision,profile) SELECT id,1,'{"primary":"#124578"}' FROM stores;`);
    const records = async () =>
      Promise.all(
        [
          "users",
          "stores",
          "store_domains",
          "store_memberships",
          "merchant_applications",
          "store_brand_history",
        ].map(
          async (table) => (await client.query("SELECT * FROM " + table)).rows,
        ),
      );
    const before = await records();
    await client.query(await readFile(dir + "013_mobile.sql", "utf8"));
    assert.deepEqual(await records(), before);
    assert.equal(
      (await client.query("select * from mobile_applications")).rowCount,
      0,
    );
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});
