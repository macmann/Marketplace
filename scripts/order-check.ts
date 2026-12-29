import assert from "node:assert/strict";
import { randomUUID as uid } from "node:crypto";
import { pool, query } from "../lib/db";
import { developmentOnly } from "../lib/commerce/development";
import { resolve } from "../lib/commerce/stores";
import { run, expire, type Context } from "../lib/orders/service";
import { notify } from "../lib/orders/worker";
import { adjust } from "../lib/catalogue/inventory";
import { transaction } from "../lib/commerce/stores";
import sharp from "sharp";
developmentOnly();
const [u] = await query(
  "select id from users where email='operator@wl.invalid'",
);
const contexts: Context[] = [];
const call = (
  ctx: Context,
  command: object,
  key: string = uid(),
  file?: Buffer,
) => run(ctx, key, command, file);
const photo = await sharp("scripts/order-demo.png")
  .resize({ width: 330, kernel: "nearest" })
  .webp()
  .toBuffer();
try {
  for (const slug of ["goldenrose", "novatech"]) {
    const store = (await resolve(slug + ".localhost"))!;
    const m: Context = {
        store,
        user: u.id,
        channel: "web",
        merchant: true,
        guest: uid(),
      },
      g: Context = { ...m, merchant: false, user: undefined };
    contexts.push(m);
    if (process.argv.includes("--accept")) {
      if (slug === "goldenrose") {
        const [o] = (await call(m, { action: "inbox" })).orders;
        assert.equal(o.source, "app");
        await call(m, {
          action: "change",
          operation: "accept",
          id: o.id,
          revision: 1,
        });
        assert.equal(
          (await call(m, { action: "inspect", id: o.id })).state,
          "confirmed",
        );
      }
      continue;
    }
    const { revision } = await call(m, { action: "settings" });
    const { asset: qr } = await call(m, { action: "qr" }, uid(), photo);
    const config = {
      guest: true,
      cancel: true,
      terms: "Cancel before confirmation · မအတည်ပြုမီ ပယ်ဖျက်နိုင်သည်",
      contact: "@" + slug,
      minutes: 1440,
      delivery: [
        "Yangon delivery · 1–2 days",
        "Shop pickup · 10 am – 5 pm",
      ].map((name, i) => ({
        name,
        id: "d" + i,
        enabled: true,
        pickup: !!i,
        fee: i ? 0 : 2500,
        free: 150000,
        regions: [],
        towns: [],
        rates: { Hlaing: 2000 },
        instructions: i
          ? "Show your order at the counter"
          : "We call before delivery",
      })),
      payments: ["cod", "pickup", "KBZPay"].map((type, i) => ({
        id: "p" + i,
        type,
        name: ["Cash on delivery", "Cash on pickup", "KBZPay transfer"][i],
        enabled: true,
        account: i === 2 ? "DEMO-ONLY" : "",
        holder: i === 2 ? store.display_name : "",
        bank: "",
        qr: i === 2 ? qr : null,
        instructions:
          i === 2
            ? "Demo only · Do not send funds"
            : "Please prepare exact cash",
        methods: [],
        evidence: i === 2,
        minutes: 180,
      })),
    };
    if (process.argv.includes("--setup")) config.delivery.reverse();
    await call(m, { action: "configure", revision, config });
    if (process.argv.includes("--setup")) continue;
    const [v] = await query(
      "select v.id variant,p.id product,v.stock from shop_products p join shop_variants v on v.product=p.id where p.store_id=$1 and p.status='published' and v.active and v.data->>'tracked'='true' order by stock desc limit 1",
      [store.id],
    );
    const item = { product: v.product, variant: v.variant, quantity: 2 };
    const balance = async () =>
      (
        await query("select available from shop_balance where id=$1", [
          v.variant,
        ])
      )[0].available;
    const move = (kind: "receive" | "sale", quantity: number) =>
      transaction(u.id, (db) =>
        adjust(db, store.id, u.id, {
          kind,
          quantity,
          variant: v.variant,
          reason: "Disposable checkout test",
        }),
      );
    await move("receive", 30);
    const start = await balance();
    if (slug === "goldenrose")
      await call(m, {
        action: "alerts",
        events: ["new", "payment", "cancel"],
        lang: "en",
      });
    const customer = {
      name: "May Demo",
      phone: "+95 9 123 456 789",
      region: "Yangon",
      town: "Hlaing",
      address: "Test street",
      notes: "",
    };
    const payload = { customer, payment: "p0", delivery: "d0", buy: item };
    const prepare = async (ctx: Context, p = payload) => ({
      ...p,
      action: "submit",
      consent: true,
      quote: (await call(ctx, { action: "quote", ...p })).quote,
    });
    const order = async (payment = "p0", pickup = false) =>
      call(
        g,
        await prepare(g, {
          ...payload,
          payment,
          delivery: pickup ? "d1" : "d0",
          customer: pickup
            ? { ...customer, town: "", address: "", region: "" }
            : customer,
        }),
      );
    const detail = (id: string) => call(g, { action: "detail", id });
    async function step(id: string, operation: string) {
      const ctx = ["cancelGuest", "submitEvidence"].includes(operation) ? g : m;
      const c = {
        action: "change",
        operation: operation === "cancelGuest" ? "cancel" : operation,
        id,
        revision: (await detail(id)).revision,
      };
      const k = uid(),
        file = operation === "submitEvidence" ? photo : undefined;
      const r = await call(ctx, c, k, file);
      assert.deepEqual(await call(ctx, c, k, file), r);
      return r;
    }
    await call(g, { action: "add", ...item });
    assert.equal(await balance(), start);
    const payload1 = await prepare(g),
      key = uid();
    const [{ id }, retry] = await Promise.all([
      call(g, payload1, key),
      call(g, payload1, key),
    ]);
    assert.equal(retry.id, id);
    assert.equal((await call(g, { action: "recover", id: key })).id, id);
    await assert.rejects(call(g, { ...payload1, save: true }, key));
    assert.equal((await call(g, { action: "cart" })).items.length, 1);
    await assert.rejects(step(id, "dispatch"));
    if (slug === "goldenrose") {
      const outbox = async () =>
        await query(
          "SELECT id,status,tries FROM order_outbox WHERE store_id=$1 AND order_id=$2 AND event='new'",
          [store.id, id],
        );
      assert.equal((await outbox()).length, 1);
      const fake = {
        send: async () => {
          throw Error("offline");
        },
      };
      assert(await notify(fake, store.id));
      assert.equal((await outbox())[0].tries, 1);
      assert.equal((await outbox())[0].status, "queued");
      await query(
        "UPDATE order_outbox SET due=now() WHERE store_id=$1 AND status='queued'",
        [store.id],
      );
      assert(
        await notify(
          {
            send: async (_, text) => {
              assert(!text.includes(customer.phone));
              return 1;
            },
          },
          store.id,
        ),
      );
      const [job] = await outbox();
      assert.equal(job.status, "sent");
      const attempts = await query(
        "SELECT outcome FROM order_deliveries WHERE job=$1 ORDER BY attempt",
        [job.id],
      );
      assert.deepEqual(
        attempts.map((a) => a.outcome),
        ["uncertain", "sent"],
      );
      console.log(
        "New order outbox",
        job.status,
        "after",
        job.tries,
        "attempts",
      );
    }
    for (const op of [
      "accept",
      "prepare",
      "dispatch",
      "deliver",
      "cash",
      "complete",
    ])
      await step(id, op);
    assert.equal((await detail(id)).state, "completed");
    const transfer = (await order("p2")).id;
    for (const op of [
      "submitEvidence",
      "decline",
      "submitEvidence",
      "approve",
      "accept",
      "prepare",
      "dispatch",
      "deliver",
      "complete",
    ])
      await step(transfer, op);
    const evidence = (await detail(transfer)).timeline.filter(
      (t: { asset: string }) => t.asset,
    );
    assert.equal(evidence.length, 2);
    await assert.rejects(
      call({ ...g, guest: uid() }, { action: "image", id: evidence[0].asset }),
    );
    assert((await call(m, { action: "proof", id: evidence[0].asset })).image);
    if (contexts.length > 1) {
      await assert.rejects(
        call(contexts[0], { action: "inspect", id: transfer }),
      );
      await assert.rejects(
        call(contexts[0], { action: "proof", id: evidence[0].asset }),
      );
    }
    const pickup = (await order("p1", true)).id;
    for (const op of [
      "accept",
      "prepare",
      "ready",
      "collect",
      "cash",
      "complete",
      "return",
      "refund",
    ])
      await step(pickup, op);
    for (const op of ["cancelGuest", "reject"])
      await step((await order()).id, op);
    const paid = (await order("p2")).id;
    await step(paid, "submitEvidence");
    await step(paid, "approve");
    assert.equal((await step(paid, "cancel")).payment, "refundPending");
    await step(paid, "refund");
    const late = (await order()).id;
    await query(
      "UPDATE shop_orders SET deadline=now()-interval '1 second' WHERE id=$1",
      [late],
    );
    assert(await expire(store.id, late));
    assert(!(await expire(store.id, late)));
    assert.equal(await balance(), start - 4);
    await move("sale", start - 5);
    const one = { ...payload, buy: { ...item, quantity: 1 } };
    const app: Context = { ...g, channel: "app", guest: uid() };
    const q1 = await prepare(g, one),
      q2 = await prepare(app, one);
    const race = await Promise.allSettled([call(g, q1), call(app, q2)]);
    assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(await balance(), 0);
    await move("receive", v.stock + 10);
    await call(g, { action: "forget" });
    await assert.rejects(detail(id));
    console.log(
      slug,
      "orders, stock, race, replay, evidence and revocation passed",
    );
  }
} finally {
  await pool.end();
}
