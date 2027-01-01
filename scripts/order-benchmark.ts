import assert from "node:assert/strict";
import { randomUUID as uid } from "node:crypto";
import { query, pool } from "../lib/db";
import { developmentOnly } from "../lib/commerce/development";
import { resolve, transaction } from "../lib/commerce/stores";
import { adjust } from "../lib/catalogue/inventory";
import { run, type Context } from "../lib/orders/service";
developmentOnly();
try {
  const store = (await resolve("bench1.localhost"))!;
  const [user] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  const m: Context = {
    store,
    user: user.id,
    merchant: true,
    channel: "web",
    guest: uid(),
  };
  const [v] = await query(
    "SELECT v.id variant,v.product,v.stock FROM shop_variants v JOIN shop_products p ON p.id=v.product WHERE p.store_id=$1 AND p.status='published' AND v.active AND v.data->>'tracked'='true' ORDER BY stock DESC LIMIT 1",
    [store.id],
  );
  const call = (ctx: Context, c: object) => run(ctx, uid(), c);
  const { revision } = await call(m, { action: "settings" });
  const method = { enabled: true, id: "test", name: "Test", instructions: "" };
  await call(m, {
    action: "configure",
    revision,
    config: {
      guest: true,
      cancel: true,
      contact: "",
      terms: "",
      minutes: 60,
      delivery: [
        {
          ...method,
          pickup: false,
          free: 0,
          fee: 3000,
          towns: [],
          regions: [],
          rates: {},
        },
      ],
      payments: [
        {
          ...method,
          account: "",
          holder: "",
          qr: null,
          bank: "",
          methods: [],
          minutes: 60,
          evidence: false,
          type: "cod",
        },
      ],
    },
  });
  await transaction(user.id, (db) =>
    adjust(db, store.id, user.id, {
      kind: "receive",
      variant: v.variant,
      quantity: 200,
      reason: "Benchmark",
    }),
  );
  const line = { product: v.product, variant: v.variant, quantity: 1 };
  const payload = {
    delivery: "test",
    payment: "test",
    customer: {
      name: "Test",
      phone: "09123456789",
      town: "Hlaing",
      region: "Yangon",
      address: "Test",
      notes: "",
    },
  };
  const samples: Record<string, number[]> = {};
  async function measure(label: string, ctx: Context, c: object) {
    const start = performance.now();
    const value = await call(ctx, c);
    (samples[label] ??= []).push(performance.now() - start);
    return value;
  }
  const g: Context = { ...m, merchant: false, user: undefined };
  const init = { ...payload, buy: line };
  const { quote } = await call(g, { action: "quote", ...init });
  const { id } = await call(g, {
    action: "submit",
    consent: true,
    ...init,
    quote,
  });
  const seed = await pool.connect();
  try {
    await seed.query("BEGIN; SET LOCAL statement_timeout='5min'");
    await seed.query(
      `INSERT INTO shop_orders(id,store_id,ref,principal,source,snapshot,state,payment,fulfilment,created)
 SELECT gen_random_uuid(),store_id,'HIST-'||n,'history','web',snapshot,'completed','paid','delivered',now()-n*interval '1 minute' FROM shop_orders CROSS JOIN generate_series(1,50000)n WHERE id=$1 ON CONFLICT(ref) DO NOTHING`,
      [id],
    );
    await seed.query("COMMIT");
  } catch (e) {
    await seed.query("ROLLBACK");
    throw e;
  } finally {
    seed.release();
  }
  await query("analyze shop_orders");
  const start = performance.now();
  const tasks = await Promise.allSettled(
    Array.from({ length: 10 }, async () => {
      for (let n = 0; n < 10; n++) {
        const ctx = { ...g, guest: uid() };
        await measure("add", ctx, { action: "add", ...line });
        await measure("cart", ctx, { action: "cart" });
        const { quote } = await measure("quote", ctx, {
          action: "quote",
          ...payload,
        });
        const { id } = await measure("submit", ctx, {
          action: "submit",
          ...payload,
          quote,
          consent: true,
        });
        await measure("detail", m, { action: "inspect", id });
        await measure("accept", m, {
          action: "change",
          operation: "accept",
          id,
          revision: 1,
        });
        await measure("inbox", m, { action: "inbox" });
      }
    }),
  );
  console.log(
    "mixed seconds",
    (performance.now() - start) / 1000,
    "failed clients",
    tasks.filter((t) => t.status === "rejected").length,
  );
  for (let n = 0; n < 20; n++)
    await measure("search", m, { action: "inbox", search: "HIST-49000" });
  for (const [k, v] of Object.entries(samples)) {
    v.sort((a, b) => a - b);
    console.log(
      k,
      v.length,
      v[Math.ceil(v.length * 0.5) - 1].toFixed(1),
      v[Math.ceil(v.length * 0.95) - 1].toFixed(1),
    );
  }
  assert.equal(
    (await query("select stock from shop_variants where id=$1", [v.variant]))[0]
      .stock,
    v.stock + 99,
  );
  const race = await Promise.allSettled(
    Array.from({ length: 8 }, () =>
      call(m, { action: "change", operation: "accept", id, revision: 1 }),
    ),
  );
  assert.equal(race.filter((t) => t.status === "fulfilled").length, 1);
  console.log("stock consistent; 1/8 revision race");
} finally {
  await pool.end();
}
