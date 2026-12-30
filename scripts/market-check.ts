import { developmentOnly } from "../lib/commerce/development";
import { pool, query } from "../lib/db";
import { execute, owner } from "../lib/market/checkout";
import { adjust } from "../lib/catalogue/inventory";
import { transaction } from "../lib/commerce/stores";
import { list } from "../lib/catalogue/read";
import { media } from "../lib/catalogue/media";
import { run } from "../lib/orders/service";
import { liveStore } from "../lib/mobile/configuration";
import { search } from "../lib/market/search";
import { randomUUID as uid } from "node:crypto";
import assert from "node:assert/strict";
developmentOnly();
const buyer = { guest: uid() };
const call = (body: Record<string, unknown>, key: string = uid()) =>
  execute(buyer, body, key);
try {
  await query(
    "update stores set marketplace_visible=true,catalogue_opt_in=now() where slug in ('goldenrose','novatech')",
  );
  await query(
    `update shop_products set category=case when data->>'name'='Nova Phone' then 'electronics' else 'fashion' end,data=jsonb_set(jsonb_set(data,'{channels,market}','true'),'{tags}','["အင်္ကျီ","Black","Samsung"]') where data->>'name' in ('Nova Phone','Linen • Summer dress')`,
  );
  const products = await search({ sort: "low" });
  assert.equal(products.length, 2);
  for (const q of ["အင်္ကျီ", "Golden Rose", "၄၂၀၀၀", "black-dress", "Samsung"])
    assert((await search({ q })).length, q);
  assert.equal((await search({}, "shops")).length, 2);
  for (const sort of ["low", "high", "popular", "new", "recent"])
    assert.equal((await search({ sort, q: "Samsung" })).length, 2);
  assert.equal((await search({ sort: "alpha", q: "Nova" }, "shops")).length, 1);
  assert.equal(
    (await search({ q: "Blue", method: "pickup", stock: "yes" })).length,
    1,
  );
  const [admin] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  const [cheapest] = await query(
    "select id,available from shop_balance where product=$1 and active order by (data->>'price')::bigint limit 1",
    [products[1].id],
  );
  const lock = {
    variant: cheapest.id,
    quantity: cheapest.available,
    reason: "test held variant",
  };
  const hold = await transaction(admin.id, (db) =>
    adjust(db, products[1].store, admin.id, { ...lock, kind: "reserve" }),
  );
  try {
    for (const f of [{ sort: "low" }, { stock: "yes" }, { shop: "novatech" }]) {
      const product = (await search(f)).find((r) => r.id === products[1].id);
      assert.equal(Number(product?.low), 570000);
    }
    assert.equal((await search({ q: "490000" })).length, 0);
    const [basket] = await call({
      action: "cart",
      buy: { product: products[1].id, variant: cheapest.id, quantity: 1 },
    });
    assert.equal(basket.items[0].available, false);
  } finally {
    await transaction(admin.id, (db) =>
      adjust(db, products[1].store, admin.id, {
        ...lock,
        kind: "release",
        reservation: hold.id,
      }),
    );
  }
  assert.equal(Number((await search({ sort: "low" }))[1].low), 490000);
  assert.equal((await search({ min: "540000", max: "570000" })).length, 1);
  assert.equal((await search({ min: "500000", max: "550000" })).length, 0);
  const groups = [],
    items = [];
  for (const p of products) {
    const [v] = await query(
      "select id from shop_balance where product=$1 and active and available>0 order by available desc",
      [p.id],
    );
    const line = { product: p.id, variant: v.id, quantity: 1 };
    items.push(line);
    await call({ action: "add", ...line });
    groups.push({
      store: p.store,
      delivery: groups.length ? "d1" : "d0",
      payment: groups.length ? "p2" : "p0",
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
  const data = { customer, groups };
  const quote = await call({ action: "quote", ...data });
  const payload = {
    action: "submit",
    consent: true,
    customer,
    groups: groups.map((g, i) => ({ ...g, quote: quote[i].quote })),
  };
  assert.equal(quote[0].fee, 2000);
  assert.equal(quote[1].fee, 0);
  const store = groups[1].store;
  const direct = {
    guest: buyer.guest,
    channel: "web" as const,
    merchant: false,
    store: await liveStore(pool, store),
  };
  assert.equal((await run(direct, uid(), { action: "cart" })).items.length, 0);
  assert(!JSON.stringify(quote).includes("DEMO-ONLY"));
  assert(!JSON.stringify(await call({ action: "cart" })).includes("DEMO-ONLY"));
  await assert.rejects(
    call({ ...payload, groups: [payload.groups[0], payload.groups[0]] }),
  );
  await query(
    "update order_settings set revision=revision+1 where store_id=$1",
    [store],
  );
  await assert.rejects(call(payload), /changed/);
  const fresh = await call({ action: "quote", ...data });
  payload.groups[1].quote = fresh[1].quote;
  await call({ action: "mark", kind: "product", target: items[1].product });
  await call({ action: "mark", kind: "product", target: items[1].product });
  assert.equal(
    (
      await query("select target from market_marks where principal=$1", [
        owner(buyer),
      ])
    ).length,
    1,
  );

  await query("update stores set marketplace_visible=false where id=$1", [
    store,
  ]);
  try {
    assert.equal((await search()).length, 1);
    assert.equal((await search({}, "products", [items[1].product])).length, 0);
    await assert.rejects(media(store, products[1].asset, "market", "card"));
    assert.equal(
      (await list(store, "web", { id: items[1].product })).products.length,
      1,
    );
    await assert.rejects(call({ action: "add", ...items[1] }));
    assert(
      !JSON.stringify(await call({ action: "cart" })).includes("Nova Phone"),
    );
    await assert.rejects(call(payload));
    assert.equal((await call({ action: "cart" })).length, 2);
  } finally {
    await query("update stores set marketplace_visible=true where id=$1", [
      store,
    ]);
  }
  const rose = await liveStore(pool, groups[0].store);
  if (process.env.ORDER_TELEGRAM_ENABLED === "true") {
    await run(
      { ...direct, store: rose, merchant: true, user: admin.id },
      uid(),
      { action: "alerts", events: ["new"], lang: "en" },
    );
  }
  const key = uid();
  await query(
    `create function test_interrupt_market() returns trigger language plpgsql as $$begin if NEW.source='market' and NEW.principal='market:g:${buyer.guest}' and NEW.store_id='${store}' then raise exception 'test interruption';end if;return new;end$$;create trigger test_interrupt_market before insert on shop_orders for each row execute function test_interrupt_market()`,
  );
  try {
    const partial = await call(payload, key);
    assert.equal(partial.status, "partial");
    assert.equal((await call({ action: "cart" })).length, 1);
  } finally {
    await query(
      "drop trigger test_interrupt_market on shop_orders;drop function test_interrupt_market()",
    );
  }
  const [result] = await Promise.all([
    call({ action: "resume" }, key),
    call(payload, key),
  ]);
  assert.equal(result.status, "success");
  if (process.env.ORDER_TELEGRAM_ENABLED === "true") {
    const alerts = await query(
      "select x.store_id from order_outbox x join shop_orders o on o.id=x.order_id where o.principal=$1 and x.event='new'",
      [owner(buyer)],
    );
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].store_id, rose.id);
  }
  const [actor] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  const inbox = await run(
    { ...direct, merchant: true, user: actor.id },
    uid(),
    { action: "inbox", filter: "market" },
  );
  assert(
    inbox.orders.some((o: { id: string }) =>
      result.children.some((c: { id: string }) => c.id === o.id),
    ),
  );
  const account = { user: actor.id, guest: uid() };
  const groupOrder = result.children.find(
    (c: { store: string }) => c.store === store,
  );
  await run({ ...direct, merchant: true, user: actor.id }, uid(), {
    action: "change",
    operation: "accept",
    id: groupOrder.id,
    revision: 1,
  });
  const recovered = await call({ action: "recover" }, key);
  assert.equal(
    recovered.children.find((c: { store: string }) => c.store === store).state,
    "confirmed",
  );
  assert.equal(
    recovered.children.find((c: { store: string }) => c.store === rose.id)
      .state,
    "pending",
  );
  await execute(account, { action: "add", ...items[0] }, uid());
  assert.equal(
    (
      await run(
        {
          ...direct,
          store: await liveStore(pool, groups[0].store),
          user: actor.id,
        },
        uid(),
        { action: "cart" },
      )
    ).items.length,
    0,
  );
  await execute(account, { action: "clear", store: groups[0].store }, uid());
  await assert.rejects(execute(account, { action: "recover" }, key));

  assert.equal((await call({ action: "recover" }, key)).children.length, 2);
  assert.equal((await call({ action: "cart" })).length, 0);
  await assert.rejects(
    call({ ...payload, customer: { ...customer, name: "Different" } }, key),
  );
  await assert.rejects(execute({ guest: uid() }, { action: "recover" }, key));
  await assert.rejects(
    execute(
      { guest: uid() },
      { action: "detail", id: result.children[0].id },
      uid(),
    ),
  );
  assert.equal(
    (
      await query("select * from shop_orders where principal=$1", [
        owner(buyer),
      ])
    ).length,
    2,
  );
  assert.equal(
    result.children.find((c: { store: string }) => c.store === store).snapshot
      .customer.address,
    "",
  );
  await call({ action: "add", ...items[1] });
  const buy = { customer, groups: groups.slice(0, 1), buy: items[0] };
  const [q] = await call({ ...buy, action: "quote" });
  assert.equal(
    (
      await call({
        ...buy,
        action: "submit",
        consent: true,
        groups: [{ ...groups[0], quote: q.quote }],
      })
    ).status,
    "success",
  );
  assert.equal((await call({ action: "cart" })).length, 1);
  console.log(
    "Passed discovery, withdrawal, prevalidation, partial success, concurrent recovery, isolation, pickup privacy and Buy Now",
  );
} finally {
  await pool.end();
}
