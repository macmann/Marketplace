import assert from "node:assert/strict";
import { randomUUID as uid } from "node:crypto";
import { readFile } from "node:fs/promises";
import { developmentOnly } from "../lib/commerce/development";
import { resolve, transaction } from "../lib/commerce/stores";
import { query, pool } from "../lib/db";
import { command, asset, history } from "../lib/imports/jobs";
import { processOne } from "../lib/imports/worker";
import { list } from "../lib/catalogue/read";
import { execute } from "../lib/catalogue/service";
import { adjust } from "../lib/catalogue/inventory";
import { run, type Context } from "../lib/orders/service";
import { execute as market } from "../lib/market/checkout";
import { report, census } from "../lib/market/analytics";
import { cleanup } from "../lib/market/retention";
import { search } from "../lib/market/search";
import sharp from "sharp";
developmentOnly();
if (process.env.IMPORT_SIMULATION !== "true")
  throw Error("simulation required");
try {
  const store = (await resolve("abc.localhost"))!;
  const [{ id: user }] = await query(
    "select id from users where email='abc@wl.invalid'",
  );
  const [{ id: admin }] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  const merchant: Context = {
    store,
    user,
    merchant: true,
    channel: "web",
    guest: uid(),
  };
  const [{ config }] = await query(
    "select config from order_settings join stores on id=store_id where slug='goldenrose'",
  );
  config.payments.pop();
  config.contact = "@abc";
  await run(merchant, uid(), {
    action: "configure",
    config,
    revision: (await run(merchant, uid(), { action: "settings" })).revision,
  });
  await query(
    "update stores set marketplace_visible=true,catalogue_opt_in=now() where slug='abc'",
  );
  if (!(await search({ shop: "abc" })).length) {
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
    const name = "Summer Linen";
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
          category: "fashion",
          channels: { web: true, app: true, market: true },
          price,
          media,
          variants: [{ id: variant, availability: "available" }],
        },
      });
    await publish(32000);
  }
  const products = await search({ sort: "low" });
  assert.equal(products.length, 3);
  const [abc, rose] = products;
  assert.equal(abc.slug, "abc");
  for (const channel of ["web", "app", "market"] as const) {
    const { products: rows } = await list(store.id, channel, {});
    assert(rows.every((p) => p.id === abc.id));
    assert.equal(rows[0].name, abc.name);
    assert.equal(rows[0].price, 32000);
  }
  const groups = [],
    lines = [],
    shops: Context[] = [];
  const balance = async (id: string) =>
    Number(
      (await query("select available from shop_balance where id=$1", [id]))[0]
        .available,
    );
  const guest = uid();
  const call = (body: object, file?: Buffer) =>
    market({ guest }, { ...body }, uid(), file);
  for (const [i, p] of products.entries()) {
    const ctx = {
      ...merchant,
      store: (await resolve(p.slug + ".localhost"))!,
      user: i ? admin : user,
    };
    shops.push(ctx);
    await query(
      "insert into telegram_links(store_id,actor,chat,active,consent) values($1,$2,$3,true,false) on conflict(store_id,actor) do nothing",
      [p.store, ctx.user, -900000003 - i],
    );
    await run(ctx, uid(), { action: "alerts", events: ["new"], lang: "en" });
    const [v] = await query(
      "select id from shop_balance where product=$1 and active order by available desc",
      [p.id],
    );
    const line = { product: p.id, variant: v.id, quantity: 1 };
    lines.push(line);
    await call({ action: "add", ...line });
    groups.push({
      store: p.store,
      delivery: i ? "d0" : "d1",
      payment: ["p1", "p0", "p2"][i],
    });
  }
  const customer = {
    name: "Test Buyer",
    phone: "09123456789",
    town: "Hlaing",
    region: "Yangon",
    address: "Test street",
    notes: "",
  };
  const quotes = await call({ action: "quote", customer, groups });
  assert.deepEqual(
    quotes.map((q: { fee: number }) => q.fee),
    [0, 2000, 0],
  );
  const result = await call({
    action: "submit",
    customer,
    consent: true,
    groups: groups.map((g, i) => ({ ...g, quote: quotes[i].quote })),
  });
  assert.equal(result.status, "success");
  const ids = products.map(
    (p) =>
      result.children.find((c: { store: string }) => c.store === p.store).id,
  );
  const events = await query(
    "select distinct x.store_id from order_outbox x join shop_orders o on o.id=x.order_id and x.store_id=o.store_id where o.id=any($1) and x.event='new'",
    [ids],
  );
  assert.equal(events.length, 3);
  const photo = await sharp("scripts/order-demo.png").webp().toBuffer();
  const inspect = (i: number) => call({ action: "detail", id: ids[i] });
  async function step(i: number, operation: string) {
    const body = {
      action: "change",
      operation,
      id: ids[i],
      revision: (await inspect(i)).revision,
    };
    return operation === "submitEvidence"
      ? call(body, photo)
      : run(shops[i], uid(), body);
  }
  await step(2, "submitEvidence");
  const assetId = (await inspect(2)).timeline.find(
    (t: { asset: string }) => t.asset,
  ).asset;
  await assert.rejects(run(shops[1], uid(), { action: "proof", id: assetId }));
  assert((await run(shops[2], uid(), { action: "proof", id: assetId })).image);
  const before = await Promise.all(lines.map((l) => balance(l.variant)));
  for (const op of ["decline", "submitEvidence", "approve", "cancel", "refund"])
    await step(2, op);
  assert.equal(await balance(lines[2].variant), before[2] + 1);
  assert.equal(await balance(lines[1].variant), before[1]);
  for (const op of [
    "accept",
    "prepare",
    "dispatch",
    "deliver",
    "cash",
    "complete",
  ])
    await step(1, op);
  assert.equal((await call({ action: "history" }))[0].delivered, 1);
  await query("update stores set status='SUSPENDED' where id=$1", [abc.store]);
  try {
    assert.equal((await search({ shop: "abc" })).length, 0);
    assert.equal((await call({ action: "history" }))[0].placed, 3);
    assert.equal((await inspect(0)).readOnly, true);
    await assert.rejects(
      market({ guest: uid() }, { action: "detail", id: ids[0] }, uid()),
    );
  } finally {
    await query("update stores set status='ACTIVE' where id=$1", [abc.store]);
  }
  console.log("mixed orders, alerts, evidence, refund and suspension passed");
  const buy = lines[1];
  const move = (kind: "sale" | "receive", quantity: number) =>
    transaction(admin, (db) =>
      adjust(db, rose.store, admin, {
        kind,
        variant: buy.variant,
        quantity,
        reason: "Disposable channel race",
      }),
    );
  await move("receive", 30);
  const direct = async (channel: "web" | "app") => {
    const ctx = {
      ...shops[1],
      merchant: false,
      user: undefined,
      guest: uid(),
      channel,
    };
    const request = { buy, customer, payment: "p0", delivery: "d0" };
    const { quote } = await run(ctx, uid(), { ...request, action: "quote" });
    return () =>
      run(ctx, uid(), { ...request, action: "submit", consent: true, quote });
  };
  for (const channel of ["web", "app"] as const)
    await (
      await direct(channel)
    )();
  for (const filter of ["web", "app", "market"]) {
    const { orders } = await run(shops[1], uid(), { action: "inbox", filter });
    assert(
      orders.length &&
        orders.every((o: { source: string }) => o.source === filter),
    );
  }
  const remaining = await balance(buy.variant);
  await move("sale", remaining - 1);
  try {
    const request = { buy, customer, groups: [groups[1]] };
    const [quote] = await call({ ...request, action: "quote" });
    const web = await direct("web"),
      app = await direct("app");
    await Promise.allSettled([
      web(),
      app(),
      call({
        ...request,
        action: "submit",
        consent: true,
        groups: [{ ...groups[1], quote: quote.quote }],
      }),
    ]).then((results) =>
      assert.equal(
        results.filter(
          (r) => r.status === "fulfilled" && r.value.status !== "failed",
        ).length,
        1,
      ),
    );
    assert.equal(await balance(buy.variant), 0);
  } finally {
    await move("receive", remaining);
  }
  await census();
  // Check the platform aggregate against the authoritative per-variant view.
  const drift = await query(`select c.store_id from market_census c
    where c.day=(now() at time zone 'Asia/Yangon')::date and c.available<>(
    select count(*) from shop_products p where p.store_id=c.store_id and p.status='published' and p.approved
    and exists(select from shop_balance v where v.product=p.id and v.active and v.data->>'enabled'='true'
    and v.data->>'availability'<>'sold' and (v.data->>'tracked'='false' or v.available>0)))`);
  assert.deepEqual(drift, []);
  const args = new URLSearchParams("range=7");
  const r = await report(admin, "localhost", true, args);
  const orders = await query(
    "select source,state,payment,fulfilment,snapshot,group_id from shop_orders",
  );
  assert.equal(
    +r.parents,
    new Set(orders.map((o) => o.group_id).filter(Boolean)).size,
  );
  for (const row of r.channels) {
    const values = orders.filter((o) => o.source === row.source);
    assert.equal(+row.orders, values.length);
    for (const [field, rows] of Object.entries({
      gross: values,
      paid: values.filter((o) =>
        ["paid", "refunded", "refundPending"].includes(o.payment),
      ),
      refunded: values.filter((o) => o.payment === "refunded"),
      fulfilled: values.filter((o) =>
        ["delivered", "collected"].includes(o.fulfilment),
      ),
    })) {
      assert.equal(
        +row[field],
        rows.reduce((n, o) => n + Number(o.snapshot.total), 0),
      );
    }
    assert.equal(
      +row.cancelled,
      values.filter((o) => o.state === "cancelled").length,
    );
  }
  await assert.rejects(report(user, "localhost", true, args));
  await assert.rejects(report(user, "novatech.localhost", false, args));
  const own = await report(user, "abc.localhost", false, args);
  assert.deepEqual(
    own.shops.map((s) => s.slug),
    ["abc"],
  );
  const count = () =>
    query(
      "select (select count(*) from shop_orders) orders,(select count(*) from order_activity where asset is not null) proofs,(select count(*) from market_checkouts) parents",
    );
  const start = await count();
  await query(
    "insert into market_marks values($1,'recent',$2,now()-interval '4000 days')",
    ["market:g:" + uid(), abc.id],
  );
  await query(
    "update market_checkouts set created=now()-interval '4000 days' where id=(select group_id from shop_orders where id=$1)",
    [ids[0]],
  );
  await query(
    "insert into market_checkouts(principal,operation,digest,plan,created) values($1,$2,'test','[]',now()-interval '4000 days')",
    ["market:g:" + uid(), uid()],
  );
  await query(
    "insert into shop_baskets(store_id,principal,updated) values($1,$2,now()-interval '4000 days')",
    [abc.store, "market:g:" + uid()],
  );
  process.env.MARKET_RETENTION_ENABLED = "true";
  const dry = await cleanup(admin);
  assert(dry.market_marks);
  assert.equal(dry.market_checkouts, 1);
  assert.equal(dry.shop_baskets, 1);
  assert((await cleanup(admin, true)).market_marks);
  assert.equal((await cleanup(admin, true)).market_marks, 0);
  assert.deepEqual(await count(), start);
  assert((await run(shops[2], uid(), { action: "proof", id: assetId })).image);
  process.env.MARKETPLACE_ENABLED = "false";
  assert.equal((await search()).length, 0);
  assert((await list(store.id, "web", {})).products.length);
  console.log(
    "three-channel race, inbox, reconciliation, isolation, retention and disabled flag passed",
  );
} finally {
  await pool.end();
}
