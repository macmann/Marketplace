import { randomUUID as uid } from "node:crypto";
import { pool, query } from "../lib/db";
import { resolve, transaction } from "../lib/commerce/stores";
import { developmentOnly } from "../lib/commerce/development";
import { business } from "../lib/business/service";
developmentOnly();
try {
  const store = (await resolve("xyz.localhost"))!,
    s = store.id;
  const actors = await query(
    "select id from users where email in ('xyz@wl.invalid','manager@wl.invalid') order by email",
  );
  const call = (body: object, i = 0): Promise<any> =>
    business(store, actors[i].id, uid(), body);
  const [m] = await call({ action: "search", q: "KM" });
  await transaction(actors[0].id, async (db) => {
    await db.query("set local statement_timeout='5min'");
    await db.query(
      `with p as (insert into shop_products(id,store_id,slug,data,category,media,collections,actor,approved,status,published)
 select gen_random_uuid(),store_id,'pilot-'||n,data||jsonb_build_object('name','Cotton '||n,'channels','{"web":true,"app":false,"market":false}'::jsonb),category,media,collections,actor,true,'published',now() from shop_products cross join generate_series(1,1000)n where id=$1 returning id,store_id)
 insert into shop_variants(id,store_id,product,data,position,active,stock)
 select gen_random_uuid(),store_id,id,jsonb_build_object('enabled',true,'label','Size '||n,'tracked',false,'availability','available'),n,true,0 from p cross join generate_series(1,2)n`,
      [m.product],
    );
    await db.query(
      "insert into business_contacts(store_id,name,phone,address,town,notes) select $1,'Buyer '||n,'091234'||n,'','','' from generate_series(1,5000)n",
      [s],
    );
    await db.query(
      `insert into shop_orders(id,store_id,ref,principal,source,snapshot,state,payment,fulfilment,created) select gen_random_uuid(),store_id,'BENCH-'||n,'staff:fixture','pos',snapshot,'completed','paid','collected',now()-n*interval '1 minute' from (select * from shop_orders where store_id=$1 and source='pos' and snapshot->'items'->0->>'variant'=$2 limit 1) o cross join generate_series(1,10000)n`,
      [s, m.variant],
    );
    const r = await db.query(
      `insert into order_activity(order_id,revision,actor,action,after_state,operation,created) select id,1,'fixture','sale','{"payment":"paid","state":"completed","fulfilment":"collected"}',gen_random_uuid(),created from shop_orders where store_id=$1 and ref like 'BENCH-%'`,
      [s],
    );
    if (r.rowCount !== 10000) throw Error("missing POS sample");
  });
  const { today } = await call({ action: "context" });
  const sale = { action: "sale", method: "cash", confirmed: true };
  const report = { action: "report", from: today, to: today };
  for (const [name, body] of Object.entries({
    search: { action: "search", q: "Cotton 5" },
    contacts: { action: "contacts", q: "Buyer 5" },
    quick: { ...sale, lines: [{ name: "Bag", price: 30000, quantity: 1 }] },
    contended: {
      ...sale,
      lines: [{ variant: m.variant, expected: 35000, quantity: 1 }],
    },
    social: {
      ...sale,
      action: "order",
      confirmed: false,
      pickup: true,
      fee: 0,
      detail: "Facebook",
      lines: [{ name: "Bag", price: 30000, quantity: 1 }],
    },
    dashboard: report,
    daily: { ...report, export: true },
  })) {
    const times: number[] = [];
    await Promise.all(
      [0, 1].map(async (i) => {
        await call(body, i);
        for (let n = 0; n < 20; n++) {
          const start = performance.now();
          await call(body, i);
          times.push(performance.now() - start);
        }
      }),
    );
    times.sort((a, b) => a - b);
    console.log(name, times.length, times[19].toFixed(1), times[37].toFixed(1));
  }
} finally {
  await pool.end();
}
