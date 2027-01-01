import { developmentOnly } from "../lib/commerce/development";
import { pool, query } from "../lib/db";
import { search } from "../lib/market/search";
import assert from "node:assert/strict";
developmentOnly();
try {
  const [size] = await query(
    "select count(*) from stores where slug ~ '^bench[0-9]+$'",
  );
  assert.equal(Number(size.count), Number(process.env.BENCH_STORES ?? 1000));
  if (process.argv.includes("--setup")) {
    const db = await pool.connect();
    try {
      await db.query("begin;set local statement_timeout='5min'");
      await db.query(`alter table shop_products disable trigger market_product;update stores set marketplace_visible=true,catalogue_opt_in=now() where slug ~ '^bench[0-9]+$';
 update shop_products p set category='fashion',data=jsonb_set(data,'{channels,market}','true') from stores s where s.id=p.store_id and s.slug ~ '^bench[0-9]+$' and p.data->'channels'->>'market' is distinct from 'true';
 alter table shop_products enable trigger market_product; select market_rebuild(); analyze market_index; analyze shop_products;analyze stores;commit`);
    } finally {
      db.release();
    }
  }
  for (const [mode, f] of [
    ["products", {}],
    ["shops", {}],
    ["products", { q: "Linen" }],
    ["products", { q: "အင်္ကျီ" }],
    ["products", { sort: "low" }],
    ["products", { shop: "bench1" }],
  ] as const) {
    const ms = [];
    for (let i = 0; i < Number(process.env.SAMPLES || 3); i++) {
      const start = performance.now();
      const rows = await search(f, mode);
      assert.equal(
        rows.length,
        mode === "shops" ? Math.min(Number(size.count), 21) : 21,
      );
      ms.push(Math.round(performance.now() - start));
    }
    ms.sort((a, b) => a - b);
    console.log(
      mode,
      f,
      ms.length,
      ms[Math.ceil(ms.length / 2) - 1],
      ms[Math.ceil(ms.length * 0.95) - 1],
    );
  }
} finally {
  await pool.end();
}
