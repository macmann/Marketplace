import { developmentOnly } from "../lib/commerce/development";
import { pool, query } from "../lib/db";
import { execute } from "../lib/market/checkout";
import { transaction } from "../lib/commerce/stores";
import { adjust } from "../lib/catalogue/inventory";
import { randomUUID as uid } from "node:crypto";
import { search } from "../lib/market/search";
import assert from "node:assert/strict";
developmentOnly();
try {
  const products = (await search({ sort: "low" })).filter((p) =>
    ["abc", "goldenrose", "novatech"].includes(p.slug),
  );
  assert.deepEqual(
    products.map((r) => r.slug),
    ["abc", "goldenrose", "novatech"],
  );
  const [{ id }] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  const lines: { product: string; variant: string; quantity: number }[] = [],
    groups: { store: string; delivery: string; payment: string }[] = [];
  for (const [i, p] of products.entries()) {
    const [v] = await query(
      "select id from shop_balance where product=$1 and active order by available desc",
      [p.id],
    );
    if (i)
      await transaction(id, (db) =>
        adjust(db, p.store, id, {
          kind: "receive",
          variant: v.id,
          quantity: 55,
          reason: "Cart benchmark",
        }),
      );
    lines.push({ product: p.id, variant: v.id, quantity: 1 });
    groups.push({
      store: p.store,
      delivery: i ? "d0" : "d1",
      payment: ["p1", "p0", "p2"][i],
    });
  }
  const customer = {
    name: "Test",
    phone: "09123456789",
    region: "Yangon",
    town: "Hlaing",
    address: "Test street",
    notes: "",
  };
  const times: Record<string, number[]> = {
    cart: [],
    checkout: [],
    history: [],
  };
  for (const warm of [true, false]) {
    await Promise.all(
      [1, 2].map(async () => {
        const guest = uid();
        const call = (body: object) => execute({ guest }, { ...body }, uid());
        for (let i = 0; i < (warm ? 1 : 10); i++) {
          for (const line of lines) await call({ action: "add", ...line });
          let t = performance.now();
          assert.equal((await call({ action: "cart" })).length, 3);
          if (!warm) times.cart.push(performance.now() - t);
          t = performance.now();
          const quotes = await call({ action: "quote", customer, groups });
          const r = await call({
            action: "submit",
            customer,
            consent: true,
            groups: groups.map((g, j) => ({ ...g, quote: quotes[j].quote })),
          });
          assert.equal(r.status, "success");
          if (!warm) times.checkout.push(performance.now() - t);
          t = performance.now();
          assert.equal((await call({ action: "history" })).length, i + 1);
          if (!warm) times.history.push(performance.now() - t);
        }
      }),
    );
  }
  for (const [k, v] of Object.entries(times)) {
    v.sort((a, b) => a - b);
    console.log(k, v[9], v[18], v[19]);
  }
} finally {
  await pool.end();
}
