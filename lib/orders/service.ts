import { createHash, randomUUID, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { authorizeStore, transaction, type Store } from "../commerce/stores";
import { liveStore } from "../mobile/configuration";
import { adjust } from "../catalogue/inventory";
import { audience } from "../catalogue/read";
import { requireValue as check } from "../catalogue/model";
import {
  command,
  defaults,
  flag,
  merge,
  transitions,
  type Config,
  type Line,
  type Status,
} from "./model";
export const hash = (s: string | Buffer) =>
  createHash("sha256").update(s).digest("hex");
export type Context = {
  store: Store;
  user?: string;
  guest: string;
  channel: "web" | "app" | "market";
  group?: string;
  merchant: boolean;
};
const status = ({ state, payment, fulfilment }: Status) => ({
  state,
  payment,
  fulfilment,
});
export async function stock(
  db: PoolClient,
  store: string,
  actor: string | null,
  id: string,
  lines: (Line & { tracked: boolean })[],
  restore: boolean,
) {
  for (const { variant, quantity, tracked } of lines) {
    if (!tracked) continue;
    const input = { variant, quantity, reason: "Order " + id };
    if (restore)
      await adjust(db, store, actor, { ...input, kind: "return" }, id);
    else {
      const hold = await adjust(
        db,
        store,
        actor,
        { ...input, kind: "reserve" },
        id,
      );
      await adjust(
        db,
        store,
        actor,
        { ...input, kind: "confirm", reservation: hold.id },
        id,
      );
    }
  }
}
export async function record(
  db: PoolClient,
  store: string,
  id: string,
  actor: string,
  key: string,
  action: string,
  before: Status | null,
  next: Status,
  revision: number,
  note = "",
  asset: string | null = null,
) {
  await db.query(
    "INSERT INTO order_activity(order_id,revision,actor,action,before_state,after_state,note,asset,operation) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [
      id,
      revision,
      actor,
      action,
      before && status(before),
      status(next),
      note,
      asset,
      key,
    ],
  );
  const event =
    action === "submit"
      ? "new"
      : action === "submitEvidence"
        ? "payment"
        : ["cancel", "reject", "expire"].includes(action)
          ? "cancel"
          : null;
  if (event && flag("ORDER_TELEGRAM"))
    await db.query(
      "INSERT INTO order_outbox(store_id,actor,chat,event,operation,order_id) SELECT store_id,actor,chat,$2,$3,$4 FROM order_alerts WHERE store_id=$1 AND $2=ANY(events) ON CONFLICT DO NOTHING",
      [store, event, key, id],
    );
}
export async function expire(store: string, id: string) {
  return transaction("system", async (db) => {
    await db.query("SELECT id FROM stores WHERE id=$1 FOR UPDATE", [store]);
    const [o] = (
      await db.query(
        "SELECT * FROM shop_orders WHERE store_id=$1 AND id=$2 AND deadline<=now() AND state IN ('pending','confirmed') AND payment IN ('unpaid','awaiting','declined') AND fulfilment='unfulfilled' FOR UPDATE",
        [store, id],
      )
    ).rows;
    if (!o) return false;
    await db.query(
      "UPDATE shop_orders SET state='expired',revision=revision+1,deadline=NULL WHERE id=$1",
      [id],
    );
    await stock(db, store, null, id, o.snapshot.items, true);
    await record(
      db,
      store,
      id,
      "system",
      randomUUID(),
      "expire",
      o as Status,
      { ...status(o as Status), state: "expired" },
      o.revision + 1,
    );
    return true;
  });
}
export async function run(
  ctx: Context,
  key: string,
  input: unknown,
  file?: Buffer,
) {
  const c = command.parse(input),
    a = c.action,
    { user, guest, merchant, channel } = ctx,
    store = ctx.store.id;
  const prefix = channel === "market" ? "market:" : "";
  if (prefix)
    check(
      flag("MARKETPLACE") &&
        flag("MARKETPLACE_CHECKOUT") &&
        (a !== "submit" || ctx.group),
      "disabled",
    );
  const principal = prefix + (user ? "u:" + user : "g:" + guest),
    owner = merchant ? "m:" + user : principal;
  const write = ![
    "cart",
    "quote",
    "detail",
    "inspect",
    "settings",
    "history",
    "inbox",
    "recover",
    "image",
    "proof",
  ].includes(a);
  check(flag(merchant ? "ORDER_MANAGEMENT" : "CHECKOUT"), "disabled");
  check(user || flag("GUEST_CHECKOUT"), "denied");
  check(!merchant || (user && channel === "web"), "denied");
  check(
    ![
      "configure",
      "alerts",
      "test",
      "settings",
      "qr",
      "proof",
      "inspect",
      "inbox",
    ].includes(a) || merchant,
    "denied",
  );
  check(
    !merchant ||
      [
        "configure",
        "alerts",
        "test",
        "settings",
        "qr",
        "proof",
        "inspect",
        "inbox",
        "change",
      ].includes(a),
    "denied",
  );
  return transaction(user || "guest", async (db, audit) => {
    const rows = async (sql: string, args: unknown[] = []) =>
      (await db.query(sql, args)).rows;
    await rows(
      "SELECT id FROM stores WHERE id=$1 FOR " +
        (write || (user && a === "cart") ? "UPDATE" : "SHARE"),
      [store],
    );
    const s = await liveStore(db, store);
    check(channel === "app" || s.hostname === ctx.store.hostname);
    const role =
      merchant && user
        ? (await authorizeStore(db, s, user, write)).m.role
        : null;
    const manager = role === "OWNER" || role === "MANAGER";
    check(!merchant || manager || role === "FULFILMENT", "denied");
    if (!user)
      check(
        !(
          await rows(
            "SELECT 1 FROM revoked_baskets WHERE store_id=$1 AND principal=$2",
            [store, principal],
          )
        ).length,
        "revoked",
      );
    const [account] = user
      ? await rows(
          "SELECT name,phone FROM users WHERE id=$1 AND NOT suspended AND deleted_at IS NULL",
          [user],
        )
      : [];
    check(!user || account, "denied");
    const [settings] = await rows(
      "SELECT * FROM order_settings WHERE store_id=$1",
      [store],
    );
    const config: Config = settings?.config || defaults,
      revision = settings?.revision || 0;
    const digest = hash(JSON.stringify([channel, c, file && hash(file)]));
    const receipt = async (k: string) =>
      (
        await rows(
          "SELECT result,digest FROM order_receipts WHERE store_id=$1 AND principal=$2 AND key=$3",
          [store, owner, k],
        )
      )[0];
    if (write) {
      const prior = await receipt(key);
      if (prior) {
        check(prior.digest === digest, "conflict");
        return prior.result;
      }
    }
    const perform = async () => {
      if (c.action === "recover") {
        const r = await receipt(c.id);
        check(r, "missing");
        return r.result;
      }
      if (a === "settings") {
        check(manager, "denied");
        const [alerts] = await rows(
          "SELECT events,lang FROM order_alerts WHERE store_id=$1 AND actor=$2",
          [store, user],
        );
        return {
          revision,
          config,
          alerts,
          owner: role === "OWNER",
          deliveries: await rows(
            "SELECT event,status,tries FROM order_outbox WHERE store_id=$1 AND actor=$2 ORDER BY due DESC LIMIT 10",
            [store, user],
          ),
        };
      }
      if (c.action === "alerts" || a === "test") {
        check(manager && user, "denied");
        if (c.action === "alerts")
          await rows(
            "UPDATE order_outbox SET status='revoked' WHERE store_id=$1 AND actor=$2 AND status IN ('queued','sending')",
            [store, user],
          );
        if (c.action === "alerts") {
          await rows(
            "DELETE FROM order_alerts WHERE store_id=$1 AND actor=$2",
            [store, user],
          );
          if (c.events.length) {
            check(flag("ORDER_TELEGRAM"));
            check(
              (
                await rows(
                  "INSERT INTO order_alerts SELECT store_id,actor,chat,$3,$4 FROM telegram_links WHERE store_id=$1 AND actor=$2 AND active AND chat IS NOT NULL RETURNING actor",
                  [store, user, c.events, c.lang],
                )
              ).length,
              "pair",
            );
          }
        } else {
          check(
            flag("ORDER_TELEGRAM") &&
              (
                await rows(
                  "INSERT INTO order_outbox(store_id,actor,chat,event,operation) SELECT store_id,actor,chat,'test',$3 FROM order_alerts WHERE store_id=$1 AND actor=$2 RETURNING id",
                  [store, user, key],
                )
              ).length,
          );
        }
        await audit(store, "orders." + a, user);
        return { ok: true };
      }
      async function image(order: string | null) {
        check(file);
        const id = randomUUID();
        await rows(
          "INSERT INTO order_images(id,store_id,order_id,content) VALUES($1,$2,$3,$4)",
          [id, store, order, file],
        );
        return id;
      }
      if (a === "qr") {
        check(role === "OWNER", "denied");
        return { asset: await image(null) };
      }
      if (c.action === "configure") {
        check(role === "OWNER", "denied");
        check(c.revision === revision, "conflict");
        for (const list of [c.config.delivery, c.config.payments])
          check(new Set(list.map((m) => m.id)).size === list.length);
        for (const p of c.config.payments)
          if (p.qr)
            check(
              (
                await rows(
                  "SELECT id FROM order_images WHERE store_id=$1 AND id=$2 AND order_id IS NULL",
                  [store, p.qr],
                )
              ).length,
            );
        await rows(
          "INSERT INTO order_settings VALUES($1,$2,$3) ON CONFLICT(store_id) DO UPDATE SET config=excluded.config,revision=excluded.revision",
          [store, revision + 1, c.config],
        );
        await audit(store, "orders.configure", store, {
          revision: revision + 1,
          digest,
        });
        return { revision: revision + 1 };
      }
      if (c.action === "proof" || c.action === "image") {
        check(a !== "proof" || manager, "denied");
        const [img] = await rows(
          "SELECT content FROM order_images i WHERE store_id=$1 AND id=$2 AND (order_id IS NULL OR $3 OR EXISTS(SELECT FROM shop_orders WHERE id=i.order_id AND principal=$4))",
          [store, c.id, manager, principal],
        );
        check(img, "missing");
        return { image: img.content.toString("base64") };
      }
      if (c.action === "history" || c.action === "inbox") {
        const direction = c.sort === "old" ? "ASC" : "DESC";
        const orders = await rows(
          `SELECT id,ref,state,payment,fulfilment,created,source,snapshot->>'detail' detail,snapshot->'total' total,snapshot#>>'{customer,name}' name FROM shop_orders WHERE store_id=$1 AND ($2 OR principal=$3) AND ($4='' OR $4 IN (state,payment,fulfilment,source,snapshot->>'detail',snapshot#>>'{payment,type}')) AND ($5='' OR lower(ref||' '||(snapshot#>>'{customer,name}')||' '||(snapshot#>>'{customer,phone}')) LIKE '%'||lower($5)||'%' ESCAPE '!') AND ($6::date IS NULL OR created>=$6::date) AND ($7::date IS NULL OR created<$7::date+1) AND ($9='' OR snapshot#>>'{delivery,id}'=$9) AND ($10='' OR snapshot#>>'{payment,id}'=$10) ORDER BY created ${direction},id ${direction} LIMIT 21 OFFSET $8`,
          [
            store,
            merchant,
            principal,
            c.filter,
            c.search.replace(/[!%_]/g, "!$&"),
            c.from,
            c.to,
            c.page * 20,
            c.delivery,
            c.payment,
          ],
        );
        const option = ({ id, name }: { id: string; name: string }) => ({
          id,
          name,
        });
        return {
          orders: orders.slice(0, 20),
          more: orders.length > 20,
          ...(merchant
            ? {
                delivery: config.delivery.map(option),
                payments: config.payments.map(option),
              }
            : {}),
        };
      }
      const [basket] = ["detail", "inspect", "change"].includes(a)
        ? []
        : await rows(
            "SELECT * FROM shop_baskets WHERE store_id=$1 AND principal=$2",
            [store, principal],
          );
      let items: Line[] = basket?.items || [];
      const save = async () => {
        await rows(
          "INSERT INTO shop_baskets(store_id,principal,items) VALUES($1,$2,$3) ON CONFLICT(store_id,principal) DO UPDATE SET items=excluded.items,updated=now()",
          [store, principal, JSON.stringify(items)],
        );
      };
      if (
        c.action === "change" ||
        c.action === "detail" ||
        c.action === "inspect" ||
        c.action === "reorder"
      ) {
        const [o] = await rows(
          "SELECT * FROM shop_orders WHERE store_id=$1 AND id=$2 AND ($3 OR principal=$4)",
          [store, c.id, merchant, principal],
        );
        check(o, "missing");
        const snap = o.snapshot;
        if (a === "reorder") {
          for (const { variant, product, quantity } of snap.items)
            items = merge(items, { variant, product, quantity });
          if (channel === "market") {
            for (const line of items) {
              const [v] = await rows(
                "select 1 from shop_products p join shop_balance v on v.product=p.id where p.store_id=$1 and p.id=$2 and v.id=$3 and v.active and v.data->>'enabled'='true' and v.data->>'availability'<>'sold' and (v.data->>'tracked'='false' or v.available>=$4) and " +
                  audience(channel),
                [store, line.product, line.variant, line.quantity],
              );
              check(v, "unavailable");
            }
          }
          await save();
          return { ok: true };
        }
        const available = transitions(
          status(o as Status),
          snap.delivery.pickup,
          snap.cancel,
          manager,
          !merchant,
        );
        if (
          available.return &&
          (
            await rows(
              "select 1 from business_returns where order_id=$1 limit 1",
              [o.id],
            )
          ).length
        )
          delete available.return;
        if (c.action !== "change") {
          const timeline = await rows(
            "SELECT action,after_state,created,note,CASE WHEN $3 THEN asset END asset FROM order_activity WHERE order_id=$1 AND ($2 OR action<>'note') ORDER BY revision",
            [o.id, merchant, manager || !merchant],
          );
          return {
            id: o.id,
            ref: o.ref,
            source: o.source,
            revision: o.revision,
            created: o.created,
            deadline: o.deadline,
            ...status(o as Status),
            snapshot: snap,
            timeline,
            actions: Object.keys(available),
          };
        }
        check(o.revision === c.revision, "conflict");
        const op = c.operation,
          next = available[op];
        check(next, "transition");
        check(
          !o.deadline ||
            new Date(o.deadline).getTime() > Date.now() ||
            ["cancel", "reject"].includes(op),
          "expired",
        );
        const asset = op === "submitEvidence" ? await image(o.id) : null;
        if (["cancel", "reject", "return"].includes(op))
          await stock(db, store, user || null, o.id, snap.items, true);
        const deadline =
          next.state === "pending" ||
          (next.state === "confirmed" &&
            ["awaiting", "declined"].includes(next.payment));
        await rows(
          "UPDATE shop_orders SET state=$2,payment=$3,fulfilment=$4,revision=revision+1,deadline=CASE WHEN NOT $5 OR $3 IN ('paid','submitted') THEN NULL WHEN $6 THEN now()+$7*interval '1 minute' ELSE deadline END WHERE id=$1",
          [
            o.id,
            next.state,
            next.payment,
            next.fulfilment,
            deadline,
            op === "decline",
            snap.payment.minutes,
          ],
        );
        await record(
          db,
          store,
          o.id,
          owner,
          key,
          op,
          o as Status,
          next,
          o.revision + 1,
          c.note,
          asset,
        );
        return { id: o.id, ...next };
      }

      if (a === "forget") {
        check(!user);
        await rows(
          "DELETE FROM shop_baskets WHERE store_id=$1 AND principal=$2",
          [store, principal],
        );
        await rows(
          "INSERT INTO revoked_baskets VALUES($1,$2) ON CONFLICT DO NOTHING",
          [store, principal],
        );
        return { ok: true };
      }
      if (a === "forgetAddress") {
        await rows(
          "UPDATE shop_baskets SET address=NULL WHERE store_id=$1 AND principal=$2",
          [store, principal],
        );
        return { ok: true };
      }
      let mergeDeferred = false;
      if (a === "cart" && user) {
        const [other] = await rows(
          "SELECT items FROM shop_baskets WHERE store_id=$1 AND principal=$2",
          [store, prefix + "g:" + guest],
        );
        if (other?.items.length) {
          const combined = new Map(items.map((i) => [i.variant, i.quantity]));
          for (const i of other.items)
            combined.set(
              i.variant,
              (combined.get(i.variant) || 0) + i.quantity,
            );
          if (
            combined.size > 40 ||
            Array.from(combined.values()).some((n) => n > 99)
          ) {
            mergeDeferred = true;
          } else {
            for (const i of other.items) items = merge(items, i);
            await save();
            await rows(
              "DELETE FROM shop_baskets WHERE store_id=$1 AND principal=$2",
              [store, prefix + "g:" + guest],
            );
          }
        }
      }
      if (c.action === "add" || c.action === "set" || a === "clear") {
        if (c.action === "add" || c.action === "set") {
          let addedPrice: number | undefined;
          if (c.quantity) {
            const [v] = await rows(
              "SELECT v.id,coalesce(v.data->>'price',p.data->>'price') price FROM shop_products p JOIN shop_balance v ON p.id=v.product WHERE p.store_id=$1 AND p.id=$2 AND v.id=$3 AND v.active AND v.data->>'enabled'='true' AND " +
                audience(channel),
              [store, c.product, c.variant],
            );
            check(v, "unavailable");
            addedPrice = Number(v.price);
          }
          items = merge(
            items,
            {
              product: c.product,
              variant: c.variant,
              quantity: c.quantity,
              addedPrice,
            },
            a === "add",
          );
        } else items = [];
        await save();
        return { count: items.reduce((n, i) => n + i.quantity, 0) };
      }
      const buy = "buy" in c ? c.buy : null,
        selected: Line[] = buy ? [buy] : items;
      const variants = await rows(
        "SELECT p.id,p.data,p.media,v.id variant,v.data option,v.available FROM shop_products p JOIN shop_balance v ON v.product=p.id WHERE p.store_id=$1 AND v.active AND v.id=ANY($2::uuid[]) AND v.data->>'enabled'='true' AND " +
          audience(channel),
        [store, selected.map((i) => i.variant)],
      );
      const lines = selected
        .map((i) => {
          const v = variants.find(
            (v) => v.variant === i.variant && v.id === i.product,
          );
          if (!v)
            return {
              ...i,
              name: "Unavailable",
              available: false,
              price: 0,
              total: 0,
              tracked: false,
            };
          const d = v.option,
            price = d.price ?? v.data.price;
          return {
            ...i,
            name: v.data.name,
            priceChanged: i.addedPrice !== undefined && i.addedPrice !== price,
            label: d.label,
            options: d.options,
            image: d.image || v.media[0],
            tracked: d.tracked,
            price,
            total: i.quantity * price,
            availability: d.availability,
            available:
              d.availability !== "sold" &&
              (!d.tracked || v.available >= i.quantity),
          };
        })
        .sort((a, b) => a.variant.localeCompare(b.variant));
      const subtotal = lines.reduce((n, l) => n + l.total, 0);
      check(Number.isSafeInteger(subtotal));
      const payments = config.payments.filter(
          (m) => m.enabled && (!m.evidence || flag("PAYMENT_EVIDENCE")),
        ),
        delivery = config.delivery.filter((m) => m.enabled);
      if (a === "cart")
        return {
          items: lines,
          subtotal,
          config: { ...config, payments, delivery },
          account,
          address: basket?.address,
          guest: !user,
          mergeDeferred,
        };
      check(c.action === "quote" || c.action === "submit");
      check(user || config.guest, "login");
      check(lines.length && lines.every((l) => l.available), "unavailable");
      const d = delivery.find((d) => d.id === c.delivery),
        p = payments.find((p) => p.id === c.payment),
        u = c.customer;
      check(
        d &&
          p &&
          (!p.methods.length || p.methods.includes(d.id)) &&
          (p.type !== "cod" || !d.pickup) &&
          (p.type !== "pickup" || d.pickup),
        "method",
      );
      check(
        d.pickup ||
          (u.address &&
            u.town &&
            u.region &&
            (!d.regions.length || d.regions.includes(u.region)) &&
            (!d.towns.length || d.towns.includes(u.town))),
        "location",
      );
      const fee =
        d.free && subtotal >= d.free
          ? 0
          : Object.hasOwn(d.rates, u.town) && !d.pickup
            ? d.rates[u.town]
            : d.fee;
      const snapshot = {
        seller: s.display_name,
        hostname: s.hostname,
        contact: config.contact,
        items: lines,
        customer: u,
        payment: p,
        delivery: d,
        fee,
        subtotal,
        total: subtotal + fee,
        currency: "MMK",
        terms: config.terms,
        cancel: config.cancel,
        adjustments: 0,
      };
      const quote = hash(
        JSON.stringify([snapshot, revision, principal, channel, !!buy]),
      );
      if (c.action === "quote") return { snapshot, quote };
      check(c.quote === quote, "changed");
      const id = randomUUID(),
        ref = "ZS-" + randomBytes(6).toString("hex").toUpperCase(),
        cash = ["cod", "pickup"].includes(p.type);
      const initial = {
        state: "pending",
        payment: cash ? "unpaid" : "awaiting",
        fulfilment: "unfulfilled",
      };
      await rows(
        "INSERT INTO shop_orders(id,store_id,ref,principal,source,snapshot,payment,group_id,deadline) VALUES($1,$2,$3,$4,$5,$6,$7,$9,now()+$8*interval '1 minute')",
        [
          id,
          store,
          ref,
          principal,
          channel,
          snapshot,
          initial.payment,
          cash ? config.minutes : Math.min(config.minutes, p.minutes),
          ctx.group || null,
        ],
      );
      await stock(db, store, user || null, id, lines, false);
      if (!buy) items = [];
      await save();
      if (user && c.save)
        await rows(
          "UPDATE shop_baskets SET address=$3 WHERE store_id=$1 AND principal=$2",
          [store, principal, { ...u, notes: "" }],
        );
      await record(db, store, id, owner, key, "submit", null, initial, 1);
      return { id, ref };
    };
    const result = await perform();
    if (write)
      await rows(
        "INSERT INTO order_receipts(store_id,principal,key,digest,result) VALUES($1,$2,$3,$4,$5)",
        [store, owner, key, digest, result],
      );
    return result;
  });
}
