import assert from "node:assert/strict";
import { randomUUID as uid } from "node:crypto";
import { developmentOnly } from "../lib/commerce/development";
import { pool, query } from "../lib/db";
import { resolve } from "../lib/commerce/stores";
import { groupBaskets } from "../lib/orders/model";
import { run, expire } from "../lib/orders/service";
developmentOnly();
try {
  const [buyer] = await query(
    "select id from users where email='ordinary@wl.invalid'",
  );
  const [operator] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  const shops = await Promise.all(
    ["goldenrose", "novatech"].map(
      async (slug) => (await resolve(slug + ".localhost"))!,
    ),
  );
  const rows = await Promise.all(
    shops.map(async (store) => {
      const [row] = await query(
        "select v.id variant,p.id product,v.available from shop_balance v join shop_products p on v.product=p.id where v.active and p.status='published' and p.store_id=$1 and v.available>2 and v.data->>'tracked'='true' order by v.available desc limit 1",
        [store.id],
      );
      return {
        store: store.id,
        quantity: row.available,
        line: { variant: row.variant, product: row.product, quantity: 1 },
      };
    }),
  );
  const groups = groupBaskets(rows);
  const customer = {
    name: "Demo",
    phone: "09123456789",
    town: "Hlaing",
    region: "Yangon",
    address: "Test",
    notes: "",
  };
  const children = await Promise.all(
    shops.map(async (store, i) => {
      const ctx = {
        store,
        user: buyer.id,
        guest: uid(),
        merchant: false,
        channel: "web" as const,
      };
      const call = (cmd: object) => run(ctx, uid(), cmd);
      const line = groups.get(store.id)![0];
      const stock = async () =>
        (
          await query("select available from shop_balance where id=$1", [
            line.variant,
          ])
        )[0].available;
      const payload = {
        customer,
        delivery: i ? "d1" : "d0",
        payment: i ? "p2" : "p0",
        buy: line,
      };
      const { quote, snapshot } = await call({ action: "quote", ...payload });
      assert.equal(snapshot.fee, i ? 0 : 2000);
      assert.equal(snapshot.total, snapshot.items[0].price + snapshot.fee);
      const { id } = await call({
        action: "submit",
        quote,
        consent: true,
        ...payload,
      });
      const detail = () => call({ action: "detail", id });
      assert.equal((await detail()).payment, i ? "awaiting" : "unpaid");
      assert.equal(await stock(), rows[i].quantity - 1);
      return { id, call, stock, ctx, detail };
    }),
  );
  const [rose, nova] = children;
  await assert.rejects(rose.call({ action: "detail", id: nova.id }), /missing/);
  await assert.rejects(nova.call({ action: "detail", id: rose.id }), /missing/);
  await rose.call({
    action: "change",
    operation: "cancel",
    id: rose.id,
    revision: 1,
  });
  assert.equal(await rose.stock(), rows[0].quantity);
  assert.equal(await nova.stock(), rows[1].quantity - 1);
  await run(
    nova.ctx,
    uid(),
    { action: "change", operation: "submitEvidence", id: nova.id, revision: 1 },
    (
      await query(
        "SELECT content FROM order_images WHERE store_id=$1 AND order_id IS NULL LIMIT 1",
        [nova.ctx.store.id],
      )
    )[0].content,
  );
  assert.equal((await nova.detail()).deadline, null);
  assert.equal(await expire(nova.ctx.store.id, nova.id), false);
  const merchant = { ...nova.ctx, merchant: true, user: operator.id };
  await run(merchant, uid(), {
    action: "change",
    operation: "note",
    id: nova.id,
    revision: 2,
    note: "Internal only",
  });
  assert(!JSON.stringify(await nova.detail()).includes("Internal only"));
  await run(merchant, uid(), {
    action: "change",
    operation: "reject",
    id: nova.id,
    revision: 3,
  });
  assert.equal(await nova.stock(), rows[1].quantity);
  console.log(
    "Passed grouped same-account purchases, independent delivery, totals, payments, stock and reversals, protected evidence review and private notes",
  );
} finally {
  await pool.end();
}
