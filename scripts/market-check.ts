import { developmentOnly } from "../lib/commerce/development";
import { pool, query } from "../lib/db";
import { execute, owner } from "../lib/market/checkout";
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
  await query("update stores set marketplace_visible=false where id=$1", [
    store,
  ]);
  try {
    assert.equal((await search()).length, 1);
    await assert.rejects(call(payload));
    assert.equal((await call({ action: "cart" })).length, 2);
  } finally {
    await query("update stores set marketplace_visible=true where id=$1", [
      store,
    ]);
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
