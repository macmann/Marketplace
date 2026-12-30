import { pool, query } from "../lib/db";
import { developmentOnly } from "../lib/commerce/development";
import { categories, homeSections } from "../lib/market/home";
import { report } from "../lib/market/analytics";
import { list } from "../lib/catalogue/read";
import { search } from "../lib/market/search";
developmentOnly();
try {
  const [admin] = await query(
    "select id from users where role='ADMIN' and not suspended limit 1",
  );
  const [item] = await search();
  for (const [label, work] of Object.entries({
    home: () =>
      Promise.all([
        categories(),
        homeSections(),
        search({ sort: "new" }, "products", undefined, 4),
        search({}, "shops", undefined, 3),
      ]),
    detail: async () => {
      const [r] = await search({}, "products", [item.id]);
      return Promise.all([
        list(r.store, "market", { id: r.id }),
        search({ shop: r.slug, omit: r.id }, "products", undefined, 4),
        search({ category: r.category, omit: r.id }, "products", undefined, 8),
      ]);
    },
    report: () => report(admin.id, "localhost", true, new URLSearchParams()),
    filter: () =>
      report(admin.id, "localhost", true, new URLSearchParams("range=7")),
  })) {
    await work();
    const times: number[] = [];
    await Promise.all(
      [1, 2].map(async () => {
        for (let i = 0; i < 10; i++) {
          const t = performance.now();
          await work();
          times.push(Math.round(performance.now() - t));
        }
      }),
    );
    times.sort((a, b) => a - b);
    console.log(label, times[9], times[18], times[19]);
  }
} finally {
  await pool.end();
}
