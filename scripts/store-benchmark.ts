import { developmentOnly } from "../lib/commerce/development";
import { administer, manage, resolve } from "../lib/commerce/stores";
import { pool, query } from "../lib/db";
developmentOnly();
try {
  const [actor] = await query(
    "SELECT id FROM users WHERE email='operator@wl.invalid'",
  );
  for (let i = 0; i < 1000; i++) {
    const slug = "bench-" + i;
    if (!(await resolve(slug + ".localhost"))) {
      await administer(actor.id, {
        action: "create",
        slug,
        name: slug,
        owner: actor.id,
      });
      await administer(actor.id, { action: "ACTIVE", slug });
    }
  }
  for (const table of ["stores", "store_domains", "store_memberships"])
    await query("ANALYZE " + table);
  for (const sql of [
    "SELECT store_id FROM store_domains WHERE hostname='bench-100.localhost'",
    "SELECT role FROM store_memberships WHERE store_id=(SELECT id FROM stores WHERE slug='bench-100') AND user_id='" +
      actor.id +
      "'",
  ])
    console.log(await query("EXPLAIN " + sql));
  const run = async (auth: boolean) => {
    const times: number[] = [];
    const start = performance.now();
    for (let n = 0; n < 100; n++)
      await Promise.all(
        Array.from({ length: 10 }, async (_, i) => {
          const t = performance.now();
          const store = await resolve("bench-" + (10 * n + i) + ".localhost");
          if (!store) throw Error("Missing");
          if (auth) await manage(store, actor.id);
          times.push(performance.now() - t);
        }),
      );
    times.sort((a, b) => a - b);
    console.log({
      auth,
      elapsedMs: performance.now() - start,
      p50: times[499],
      p95: times[949],
    });
  };
  await run(false);
  await run(true);
} finally {
  await pool.end();
}
