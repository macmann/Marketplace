import assert from "node:assert/strict";
import { randomUUID as uid } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pool, query } from "../lib/db";
import { resolve, transaction } from "../lib/commerce/stores";
import { developmentOnly } from "../lib/commerce/development";
import { business } from "../lib/business/service";
import { execute } from "../lib/catalogue/service";
import { upload } from "../lib/catalogue/media";
import { list } from "../lib/catalogue/read";
import { adjust } from "../lib/catalogue/inventory";
import { execute as market } from "../lib/market/checkout";
import { run } from "../lib/orders/service";
import { report } from "../lib/market/analytics";
import { command, response } from "../lib/orders/model";
developmentOnly();
try {
  const store = (await resolve("xyz.localhost"))!,
    s = store.id;
  const actor = async (n: string) =>
    (await query("select id from users where email=$1", [n + "@wl.invalid"]))[0]
      .id;
  const owner = await actor("xyz"),
    staff = await actor("staff"),
    other = await actor("abc"),
    admin = await actor("operator");
  const call = (
    body: object,
    user = owner,
    key: string = uid(),
  ): Promise<any> => business(store, user, key, body);
  const ctx = await call({ action: "context" }),
    day = ctx.today;
  const [v] = await query(
    "select id from store_memberships where user_id=$1 and store_id=$2",
    [staff, s],
  );
  const grant = (preset: string, revision: number) =>
    call({ action: "access", revision, preset, id: v.id, reason: "test" });
  await grant("cashier", 0);
  const file = new File(
    [new Uint8Array(await readFile("public/studio/shop3.webp"))],
    "dress.webp",
    { type: "image/webp" },
  );
  const asset = await upload(store, owner, file, {});
  await query(
    "update stores set marketplace_visible=true,catalogue_opt_in=now(),catalogue_web=true,catalogue_app=true where id=$1",
    [s],
  );
  await query(
    "insert into order_settings select $1,1,config #- '{payments,2}' from order_settings join stores on id=store_id where slug='goldenrose' on conflict do nothing",
    [s],
  );
  await execute(store, owner, uid(), {
    action: "save",
    publish: true,
    product: {
      name: "Korean Dress",
      price: 35000,
      cost: 12789,
      category: "fashion",
      media: [asset.id],
      channels: { web: true, app: true, market: true },
      variants: [
        { label: "Black / M", tracked: true, sku: "KM", initial: 30 },
        { label: "Blue / L", tracked: true, price: 39000, initial: 20 },
        { label: "Green / S", tracked: false },
      ],
    },
  });
  const [m, l, simple] = await call({ action: "search" });
  const stock = async (id = m.variant) =>
    +(await query("select available from shop_balance where id=$1", [id]))[0]
      .available;
  const sale = { action: "sale", method: "cash", confirmed: true };
  const line = { variant: m.variant, quantity: 2, expected: 35000 };
  const manual = {
    notes: "For staff only",
    name: "Handmade scarf",
    price: 180000,
    quantity: 1,
  };
  const key = uid(),
    payload = { ...sale, lines: [line], tender: 100000 };
  const a = await call(payload, staff, key);
  assert.equal(a.total, 70000);
  assert.equal(a.change, 30000);
  assert.equal(await stock(), 28);
  assert.deepEqual(await call(payload, staff, key), a);
  assert.deepEqual(await call({ action: "recover", operation: key }, staff), a);
  await assert.rejects(
    call({ ...payload, tender: 200000 }, staff, key),
    /conflict/,
  );
  const receipt = await call({ action: "receipt", id: a.id }, staff);
  assert.equal(+receipt.collected, 70000);
  assert.equal(
    (await query("select * from business_payments where order_id=$1", [a.id]))
      .length,
    1,
  );
  assert.equal(
    (await query("select * from shop_movements where order_id=$1", [a.id]))
      .length,
    2,
  );
  const b = await call({ ...sale, lines: [manual] });
  assert.equal(
    (await call({ action: "history", id: b.id }))[0].annotations[0].note,
    manual.notes,
  );
  assert(
    !JSON.stringify(await call({ action: "receipt", id: b.id })).includes(
      manual.notes,
    ),
  );
  await assert.rejects(call({ action: "history", id: b.id }, staff), /denied/);
  const person = await call({
    action: "contact",
    name: "May Demo",
    phone: "၀၉၁၂၃၄၅၆၇၈၉",
    town: "Hlaing",
    address: "Test street",
    revision: 0,
  });
  const order = {
    action: "order",
    method: "cash",
    pickup: false,
    confirmed: false,
    detail: "Messenger",
    fee: 10000,
    contact: person.id,
    lines: [line],
  };
  const fb = await call(order);
  assert.equal(fb.total, 80000);
  const merchant = {
    store,
    user: owner,
    merchant: true,
    channel: "web" as const,
    guest: uid(),
  };
  assert.equal(
    (await run(merchant, uid(), { action: "inbox", filter: "Messenger" }))
      .orders[0].id,
    fb.id,
  );
  const inspected = response.parse(
    await run(merchant, uid(), { action: "inspect", id: b.id }),
  );
  assert.partialDeepStrictEqual(inspected, {
    snapshot: { items: [{ name: manual.name }] },
  });
  assert(!JSON.stringify(inspected).includes(manual.notes));
  const prepaid = await call({
    ...order,
    method: "KBZPay",
    detail: "TikTok",
    confirmed: true,
    lines: [{ ...manual, price: 140000 }],
  });
  const socialOrder = response.parse(
    await run(merchant, uid(), { action: "inspect", id: prepaid.id }),
  );
  assert("payment" in socialOrder && socialOrder.payment === "paid");
  const replayCommitted = async (body: object) => {
    const operation = uid();
    const first = await call(body, owner, operation);
    assert.deepEqual(await call({ action: "recover", operation }), first);
    assert.deepEqual(await call(body, owner, operation), first);
    return first;
  };
  await replayCommitted({
    action: "expense",
    day,
    category: "Packaging",
    description: "Boxes",
    amount: 30000,
    method: "cash",
    revision: 0,
  });
  const ret = {
    action: "return",
    id: b.id,
    revision: 1,
    line: 0,
    quantity: 0,
    restock: false,
    refund: 20000,
    method: "cash",
    reason: "Price difference",
  };
  await replayCommitted(ret);
  const book = await call({ action: "cash", day });
  assert.equal(book.net, 200000);
  const close = {
    action: "close",
    day,
    opening: 100000,
    expected: 300000,
    counted: 300000,
    notes: "Counted",
    revision: 0,
  };
  assert.equal((await replayCommitted(close)).difference, 0);
  await assert.rejects(call(close), /conflict/);
  assert.equal(
    (await call({ ...close, revision: 1, notes: "Recount", counted: 299000 }))
      .difference,
    -1000,
  );
  console.log("Cash evidence", book);
  const metrics = () => call({ action: "report", from: day, to: day });
  await call({ action: "cost", id: m.variant, cost: 19000, revision: 0 });
  const r = await metrics();
  assert.equal(r.estimate.profit, 70000 - 2 * 12789);
  assert.equal(r.estimate.known, 2);
  assert.equal(r.estimate.sold, 3);
  assert.equal(r.estimate.operating, null);
  assert.equal(+r.totals.cod, 80000);
  for (const op of [
    { action: "report", from: day, to: day },
    { ...payload, lines: [{ ...line, override: 2 }], reason: "test" },
    { ...payload, discount: { kind: "fixed", value: 5 }, reason: "test" },
    { ...order, confirmed: true },
    ret,
  ])
    await assert.rejects(call(op, staff), /denied/);
  assert(!command.safeParse(payload).success);
  for (const obj of [
    receipt,
    await call({ action: "search" }, staff),
    await list(s, "web", {}),
    await list(s, "app", {}),
    await list(s, "market", {}),
  ])
    assert(!/12789|19000|cost/i.test(JSON.stringify(obj)));
  assert.equal(
    (await call({ action: "contacts", q: "09123" }))[0].id,
    person.id,
  );
  assert.equal(
    (await call({ action: "customer", id: person.id })).orders.length,
    2,
  );
  const abc = (await resolve("abc.localhost"))!;
  await assert.rejects(
    business(abc, other, uid(), { action: "customer", id: person.id }),
  );
  await assert.rejects(call({ action: "context" }, other));
  await call({ action: "draft", mode: "order", body: "draft" }, staff);
  assert.equal(
    (await call({ action: "draft", mode: "order" }, staff)).body,
    "draft",
  );
  assert.equal((await call({ action: "draft", mode: "order" })).body, "");
  assert.deepEqual(
    (await call({ action: "transactions" }, staff)).map((r: any) => r.id),
    [a.id],
  );
  await assert.rejects(
    call({ action: "receipt", id: fb.id }, staff),
    /missing/,
  );
  assert.equal(
    (await call({ action: "report", from: day, to: day, export: true }))
      .expenseEntries[0].category,
    "Packaging",
  );
  await grant("none", 1);
  await assert.rejects(call(payload, staff, key), /denied/);
  const x = await call({
    ...sale,
    lines: [
      { ...line, quantity: 3 },
      { variant: simple.variant, quantity: 1, expected: 35000 },
      { ...manual, price: 10000 },
    ],
    discount: { kind: "percent", value: 10 },
    reason: "Opening day",
  });
  assert.equal(x.total, 135000);
  assert.equal(
    (await query("select * from shop_movements where order_id=$1", [x.id]))
      .length,
    2,
  );
  const back = { ...ret, id: x.id, restock: true, quantity: 1, refund: 31500 };
  const prior = await stock(),
    k = uid();
  await call(back, owner, k);
  await call(back, owner, k);
  await call({ ...back, revision: 2 });
  assert.equal(await stock(), prior + 2);
  await assert.rejects(call({ ...back, revision: 3, quantity: 2 }), /limit/);
  await assert.rejects(call({ ...back, revision: 3, refund: 31501 }), /limit/);
  const replacement = {
    method: "cash",
    confirmed: true,
    lines: [{ variant: l.variant, quantity: 1, expected: 39000 }],
  };
  const exchange = await call({
    ...back,
    revision: 3,
    restock: false,
    replacement,
  });
  assert.equal(exchange.difference, 7500);
  assert.equal(await stock(), prior + 2);
  assert.equal(await stock(l.variant), 19);
  await assert.rejects(
    run(merchant, uid(), {
      action: "change",
      operation: "return",
      id: x.id,
      revision: 4,
    }),
  );
  const qty = await stock();
  await transaction(owner, (db) =>
    adjust(db, s, owner, {
      kind: "sale",
      variant: m.variant,
      quantity: qty - 1,
      reason: "Channel race",
    }),
  );
  const buy = { product: m.product, variant: m.variant, quantity: 1 };
  const customer = {
    name: "Test",
    phone: "09123456789",
    town: "Hlaing",
    region: "Yangon",
    address: "Test",
    notes: "",
  };
  const direct = async (channel: "web" | "app") => {
    const ctx = { store, guest: uid(), channel, merchant: false };
    const req = { buy, customer, payment: "p0", delivery: "d0" };
    const { quote } = await run(ctx, uid(), { ...req, action: "quote" });
    return () =>
      run(ctx, uid(), { ...req, action: "submit", consent: true, quote });
  };
  const web = await direct("web"),
    app = await direct("app");
  const buyer = { guest: uid() },
    g = { store: s, payment: "p0", delivery: "d0" };
  const [quote] = await market(
    buyer,
    { action: "quote", groups: [g], buy, customer },
    uid(),
  );
  const started = performance.now();
  const race = await Promise.allSettled([
    web(),
    app(),
    market(
      buyer,
      {
        action: "submit",
        consent: true,
        groups: [{ ...g, quote: quote.quote }],
        buy,
        customer,
      },
      uid(),
    ),
    call({ ...sale, lines: [{ ...line, quantity: 1 }] }),
  ]);
  assert.equal(
    race.filter((v) => v.status === "fulfilled" && v.value.status !== "failed")
      .length,
    1,
  );
  assert.equal(await stock(), 0);
  console.log("Four-way final unit ms", performance.now() - started);
  await transaction(owner, (db) =>
    adjust(db, s, owner, {
      kind: "receive",
      variant: m.variant,
      quantity: 100,
      reason: "Pilot",
    }),
  );
  const platform = await report(
    admin,
    "localhost",
    true,
    new URLSearchParams("range=7"),
  );
  const sources = platform.channels.map((r) => r.source);
  for (const channel of [
    "web",
    "app",
    "market",
    "pos",
    "social/Messenger",
    "social/TikTok",
  ])
    assert(sources.includes(channel));
  assert.equal(
    platform.channels.reduce((n, r) => n + Number(r.gross), 0),
    Number(
      (
        await query(
          "select sum((snapshot->>'total')::bigint) total from shop_orders",
        )
      )[0].total,
    ),
  );
  await grant("cashier", 2);
  await query("update store_memberships set status='SUSPENDED' where id=$1", [
    v.id,
  ]);
  await query("update store_memberships set status='ACTIVE' where id=$1", [
    v.id,
  ]);
  await assert.rejects(call(payload, staff), /denied/);
  assert.equal(
    (
      await query(
        "select count(*) from business_drafts where actor=$1 and store_id=$2",
        [staff, s],
      )
    )[0].count,
    "0",
  );
  process.env.POS_LITE_ENABLED = "false";
  await assert.rejects(call(payload), /disabled/);
  console.log("Business acceptance passed");
} finally {
  await pool.end();
}
