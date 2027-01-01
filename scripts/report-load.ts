import { developmentOnly } from "../lib/commerce/development";
import { pool, query } from "../lib/db";
import { resolve, transaction } from "../lib/commerce/stores";
import { report } from "../lib/market/analytics";
import { business } from "../lib/business/service";
import { run } from "../lib/orders/service";
import { adjust } from "../lib/catalogue/inventory";
import { randomUUID as uid } from "node:crypto";
import assert from "node:assert/strict";
developmentOnly();
const samples = Number(process.env.SAMPLES ?? 10);
assert(Number.isInteger(samples) && samples >= 2 && samples <= 100);
try {
  const store = (await resolve("bench1.localhost"))!;
  const [{ id: user }] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  const [buy] = await query(
    "select id variant, product,1 quantity from shop_variants where store_id=$1 and active and data->>'tracked'='true' order by stock desc limit 1",
    [store.id],
  );
  const adjustStock = (quantity: number) =>
    transaction(user, (db) =>
      adjust(db, store.id, user, {
        kind: "receive",
        variant: buy.variant,
        quantity,
        reason: "Report contention",
      }),
    );
  await adjustStock(samples + 5);
  const admin = () => report(user, "localhost", true, new URLSearchParams());
  const merchant = () =>
    report(user, "bench1.localhost", false, new URLSearchParams());
  async function checkout() {
    const c = { store, guest: uid(), merchant: false, channel: "web" as const };
    const body = {
      buy,
      payment: "test",
      delivery: "test",
      customer: {
        name: "Test",
        phone: "09123456789",
        town: "Hlaing",
        region: "Yangon",
        address: "Test",
        notes: "",
      },
    };
    const { quote } = await run(c, uid(), { action: "quote", ...body });
    return run(c, uid(), { action: "submit", consent: true, quote, ...body });
  }
  const pos = () =>
    business(store, user, uid(), {
      action: "sale",
      method: "cash",
      confirmed: true,
      lines: [{ name: "Bag", price: 30000, quantity: 1 }],
    });
  console.log(
    await query(
      "select (select count(*) from shop_products) products,(select count(*) from shop_orders) orders",
    ),
  );
  const times: Record<string, number[]> = {},
    errors: Record<string, number> = {};
  async function measure(label: string, fn: () => Promise<unknown>) {
    const t = performance.now();
    try {
      await fn();
      (times[label] ??= []).push(Math.round(performance.now() - t));
    } catch (e) {
      errors[label] = (errors[label] || 0) + 1;
      if (errors[label] === 1)
        console.log(label, (e as Error).message.slice(0, 100));
    }
  }
  for (const [name, work] of Object.entries({ single: admin, merchant })) {
    for (let i = 0; i < samples; i++) await measure(name, work);
  }
  for (let i = 0; i < samples; i++)
    await Promise.all([measure("pair", admin), measure("pair", admin)]);
  for (let i = 0; i < samples; i++)
    await Promise.all([
      measure("mixed", admin),
      measure("mixed", admin),
      measure("checkout", checkout),
      measure("pos", pos),
      measure("adjust", () => adjustStock(1)),
    ]);
  for (const [key, v] of Object.entries(times)) {
    v.sort((a, b) => a - b);
    console.log(
      key,
      v.length,
      v[Math.ceil(v.length * 0.5) - 1],
      v[Math.ceil(v.length * 0.95) - 1],
    );
  }
  console.log("errors", errors, "peak KiB", process.resourceUsage().maxRSS);
  if (Object.keys(errors).length) process.exitCode = 1;
} finally {
  await pool.end();
}
