import { pool, query } from "../lib/db";
import { resolve } from "../lib/commerce/stores";
import { developmentOnly } from "../lib/commerce/development";
import { list } from "../lib/catalogue/read";
import { execute } from "../lib/catalogue/service";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
developmentOnly();
const scale = Number(process.env.BENCH_STORES ?? 1000);
assert([10, 100, 1000].includes(scale));
try {
  const [{ id: actor }] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  if (!(await resolve("bench1.localhost"))) {
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      await db.query("SET LOCAL statement_timeout='5min'");
      await db.query(
        "INSERT INTO stores(slug,display_name,created_by) SELECT 'bench'||n,'Test store '||n,$1 FROM generate_series(1,$2::int)n",
        [actor, scale],
      );
      await db.query(`CREATE TEMP TABLE shops ON COMMIT DROP AS SELECT id,slug,created_by,gen_random_uuid() photo,gen_random_uuid() primary_group,gen_random_uuid() secondary_group FROM stores WHERE slug ~ '^bench[0-9]+$';
 INSERT INTO store_memberships(store_id,user_id,role,created_by) SELECT id,created_by,'OWNER',created_by FROM shops;
 INSERT INTO store_domains(store_id,hostname,active,is_primary,verified_at) SELECT id,slug||'.localhost',true,true,now() FROM shops;
 UPDATE stores SET status='ACTIVE' WHERE id IN (SELECT id FROM shops);
 INSERT INTO shop_media(id,store_id,actor,video) SELECT photo,id,created_by,false FROM shops;
 INSERT INTO shop_collections(id,store_id,name,position,visible) SELECT primary_group,id,'Summer',1,true FROM shops UNION ALL SELECT secondary_group,id,'Special',2,true FROM shops;
 INSERT INTO shop_products(id,store_id,slug,status,data,media,collections,actor,published)
 SELECT gen_random_uuid(),id,'item-'||j,'published',jsonb_build_object('name','Linen အင်္ကျီ '||j,'price',j*500,'featured',j%10=0,'position',j,'channels','{"web":true,"app":true}'::jsonb),ARRAY[photo],CASE WHEN j%3=0 THEN ARRAY[primary_group,secondary_group] WHEN j%2=0 THEN ARRAY[primary_group] ELSE ARRAY[secondary_group] END,created_by,now() FROM shops CROSS JOIN generate_series(1,${scale === 10 ? 50 : 100}) j;
 INSERT INTO shop_variants(id,store_id,product,data,position)
 SELECT gen_random_uuid(),store_id,id,jsonb_build_object('label','Pack '||j,'availability','available','tracked',true,'enabled',true),j FROM shop_products CROSS JOIN generate_series(1,2) j;
 ANALYZE shop_products; ANALYZE shop_variants;ANALYZE shop_media;ANALYZE stores;ANALYZE shop_collections;ANALYZE store_domains;ANALYZE store_memberships;`);
      await db.query("COMMIT");
    } catch (e) {
      await db.query("ROLLBACK");
      throw e;
    } finally {
      db.release();
    }
  }
  const ids = await query(
    "select id from stores where slug ~ '^bench[0-9]+$' order by slug",
  );
  assert.equal(ids.length, scale);
  if (!process.argv.includes("--seed-only")) {
    const shop = (await resolve("bench1.localhost"))!;
    const [variant] = await query(
      "select id,stock from shop_variants where store_id=$1 limit 1",
      [shop.id],
    );
    const samples: number[] = [],
      writes: number[] = [];
    let bytes = 0,
      errors = 0;
    const start = performance.now();
    await Promise.all(
      Array.from({ length: 10 }, async (_, j) => {
        for (let n = 0; n < 100; n++) {
          const target = ids[n * 10 + j].id,
            at = performance.now();
          try {
            const page = await list(target, "app", {
              sort: j % 2 ? "price" : "display",
              page: n % 5,
              q: j % 3 ? "" : "Linen",
            });
            assert.equal(page.products.length, 20);
            assert.equal(page.more, n % 5 < 4);
            assert.equal(page.store, target);
            bytes += Buffer.byteLength(JSON.stringify(page));
            samples.push(performance.now() - at);
          } catch (e) {
            if (!errors) console.error(e);
            errors++;
          }
        }
      }),
    );
    const elapsed = performance.now() - start;
    await Promise.all(
      Array.from({ length: 10 }, async () => {
        for (let i = 0; i < 10; i++) {
          const at = performance.now();
          await execute(shop, actor, randomUUID(), {
            action: "adjust",
            move: {
              variant: variant.id,
              kind: "receive",
              quantity: 1,
              reason: "Benchmark",
            },
          });
          writes.push(performance.now() - at);
        }
      }),
    );
    assert.equal(
      (
        await query("SELECT stock FROM shop_variants WHERE id=$1", [variant.id])
      )[0].stock,
      variant.stock + 100,
    );
    function stats(values: number[]) {
      values.sort((a, b) => a - b);
      return [0.5, 0.95].map((n) =>
        Number(values[Math.ceil(values.length * n) - 1].toFixed(2)),
      );
    }
    console.log({
      elapsed,
      read: stats(samples),
      write: stats(writes),
      errors,
      bytes: bytes / samples.length,
      peakRSSKiB: process.resourceUsage().maxRSS,
      db: await query(
        "select pg_size_pretty(pg_database_size(current_database())) size",
      ),
    });
    assert.equal(errors, 0);
  }
} finally {
  await pool.end();
}
