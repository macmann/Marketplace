import { pool, query } from "../lib/db";
import { developmentOnly } from "../lib/commerce/development";
import { search } from "../lib/market/search";
import { writeFile } from "node:fs/promises";
developmentOnly();
const n = Number(process.env.SAMPLES || 20);
try {
  const [size] = await query("select count(*) from shop_products");
  if (Number(size.count) < 100000) throw Error("requires benchmark database");
  if (process.argv.includes("--seed"))
    await query(
      `update shop_products set data=jsonb_set(data,'{tags}','["အင်္ကျီ"]') where slug='item-44'`,
    );
  const real = pool.query.bind(pool);
  let capture = "";
  Object.assign(pool, {
    query: async (sql: string, args: unknown[]) => {
      if (
        capture &&
        (sql.includes("shop_products") || sql.includes("from market_index b"))
      ) {
        const name = capture;
        capture = "";
        const plan = await real("EXPLAIN (ANALYZE,BUFFERS) " + sql, args);
        await writeFile(
          "/tmp/" + name + ".plan",
          plan.rows.map((r) => r["QUERY PLAN"]).join("\n"),
        );
      }
      return real(sql, args);
    },
  });
  for (const [name, filters] of Object.entries({
    browse: {},
    directory: {},
    english: { q: "Linen 44" },
    burmese: { q: "အင်္ကျီ" },
    mixed: { q: "Linen အင်္ကျီ", category: "fashion" },
    price: { sort: "low" },
    profile: { shop: "bench1" },
  })) {
    const sample = () =>
      search(filters, name === "directory" ? "shops" : "products");
    capture = (process.env.STAGE || "after") + name;
    try {
      const warm = await sample();
      if (warm.length !== 21) throw Error("wrong count " + warm.length);
      const t = [];
      for (let i = 0; i < n; i++) {
        const start = performance.now();
        await sample();
        t.push(Math.round(performance.now() - start));
      }
      t.sort((a, b) => a - b);
      console.log(
        name,
        n,
        t[Math.ceil(n * 0.5) - 1],
        t[Math.ceil(n * 0.95) - 1],
        t.at(-1),
      );
    } catch (e) {
      console.error(name, String(e));
    }
  }
} finally {
  await pool.end();
}
