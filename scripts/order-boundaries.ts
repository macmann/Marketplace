import assert from "node:assert/strict";
import { randomUUID as uid } from "node:crypto";
import { readFile } from "node:fs/promises";
import { developmentOnly } from "../lib/commerce/development";
import { resolve, transaction } from "../lib/commerce/stores";
import { query, pool } from "../lib/db";
import { command, asset, history } from "../lib/imports/jobs";
import { processOne, maintain } from "../lib/imports/worker";
import { list } from "../lib/catalogue/read";
import { execute } from "../lib/catalogue/service";
import { adjust } from "../lib/catalogue/inventory";
import { run, type Context } from "../lib/orders/service";
developmentOnly();
try {
  const store = (await resolve("goldenrose.localhost"))!;
  const [{ id: user }] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  const [other] = await query(
    "select id from users where email='ordinary@wl.invalid'",
  );
  const g: Context = { store, guest: uid(), merchant: false, channel: "web" };
  const call = (c: object, ctx = g) => run(ctx, uid(), c);
  await assert.rejects(
    call({ action: "inbox" }, { ...g, user: other.id, merchant: true }),
    /denied/,
  );
  const media = [
    (
      await asset(
        store,
        user,
        new File(
          [new Uint8Array(await readFile("public/studio/shop2.webp"))],
          "linen.webp",
          { type: "image/webp" },
        ),
      )
    ).id,
  ];
  const name = "Summer " + uid().slice(0, 7);
  const { id } = await command(store, user, {
    action: "submit",
    caption: name + "\n32,000 MMK",
    media,
    reference: "",
    consent: true,
  });
  await processOne();
  const { job } = await history(store, user, id);
  assert.equal(job.suggestions.items[0].price, 32000);
  const { product } = await command(store, user, {
    action: "draft",
    id,
    slot: 0,
    media,
  });
  const view = async () =>
    (await list(store.id, "manage", { id: product })).products[0];
  const variant = (await view()).variants[0].id;
  const publish = async (price: number) =>
    execute(store, user, uid(), {
      action: "save",
      reviewed: true,
      id: product,
      revision: (await view()).revision,
      publish: true,
      product: {
        name,
        price,
        media,
        variants: [{ id: variant, availability: "available" }],
      },
    });
  const add = { action: "add", product, variant, quantity: 1 };
  await assert.rejects(call(add));
  await publish(32000);
  await call(add);
  const customer = {
    name: "Test",
    phone: "၀၉၁၂၃၄၅၆၇၈၉",
    region: "Yangon",
    town: "Hlaing",
    address: "Test",
    notes: "",
  };
  const payload = { delivery: "d0", payment: "p0", customer };
  const quote = async () => call({ action: "quote", ...payload });
  const old = await quote();
  assert.equal(old.snapshot.subtotal, 32000);
  await publish(45000);
  const submit = (quote: string) =>
    call({ action: "submit", ...payload, quote, consent: true });
  await assert.rejects(submit(old.quote), /changed/);
  const refreshed = await quote();
  assert.equal(refreshed.snapshot.subtotal, 45000);
  const result = await submit(refreshed.quote);
  await query(
    "UPDATE product_imports SET expires=now()-interval '1 second' WHERE id=$1",
    [id],
  );
  await maintain();
  await assert.rejects(history(store, user, id));
  await publish(50000);
  const detail = await call({ action: "detail", id: result.id });
  assert.equal(detail.snapshot.items[0].price, 45000);
  assert.equal(detail.snapshot.customer.phone, "09123456789");
  assert.equal(
    (await query("SELECT 1 FROM shop_movements WHERE order_id=$1", [result.id]))
      .length,
    0,
  );
  const [v] = await query(
    "SELECT id,available FROM shop_balance WHERE store_id=$1 AND active AND (data->>'tracked')::boolean AND available>0 LIMIT 1",
    [store.id],
  );
  const hold = await transaction(user, (db) =>
    adjust(db, store.id, user, {
      kind: "reserve",
      quantity: 1,
      reason: "Abandoned checkout",
      variant: v.id,
    }),
  );
  const balance = async () =>
    (await query("SELECT available FROM shop_balance WHERE id=$1", [v.id]))[0]
      .available;
  assert.equal(await balance(), v.available - 1);
  await query(
    "UPDATE shop_movements SET expires=now()-interval '1 second' WHERE id=$1",
    [hold.id],
  );
  assert.equal(await balance(), v.available);
  const [sale] = await query(
    "SELECT id,variant FROM shop_movements WHERE store_id=$1 AND order_id IS NOT NULL AND kind='reserve' ORDER BY created DESC LIMIT 1",
    [store.id],
  );
  const free = async () =>
    (
      await query("SELECT available FROM shop_balance WHERE id=$1", [
        sale.variant,
      ])
    )[0].available;
  const before = await free();
  await query(
    "UPDATE shop_movements SET expires=now()-interval '1 second' WHERE id=$1",
    [sale.id],
  );
  assert.equal(await free(), before);
  const flag = process.env.CHECKOUT_ENABLED;
  process.env.CHECKOUT_ENABLED = "false";
  await assert.rejects(call({ action: "cart" }), /disabled/);
  assert.equal(
    (await list(store.id, "web", { id: product })).products[0].price,
    50000,
  );
  process.env.CHECKOUT_ENABLED = flag;
  console.log(
    "Passed permissions, assisted publication, price change, source expiry, simple availability, open vs consumed holds and disabled checkout",
  );
} finally {
  await pool.end();
}
