import { randomUUID, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { requireValue as check } from "../catalogue/model";
import { adjust } from "../catalogue/inventory";
import type { Store } from "../commerce/stores";
import { phone } from "../orders/model";
import { record, stock } from "../orders/service";
import type { Sale, Command } from "./model";
export type Context = {
  db: PoolClient;
  s: Store;
  user: string;
  key: string;
  can: (action: string) => boolean;
  rows: (
    sql: string,
    args?: unknown[],
  ) => Promise<import("pg").QueryResultRow[]>;
};
export function normalized(value: string) {
  const p = phone(value);
  check(!value || /^0[1-9]\d{5,11}$/.test(p), "phone");
  return p;
}
export function amount(n: number) {
  check(Number.isSafeInteger(n) && n >= 0 && n <= 999999999999, "amount");
  return n;
}
export function reduction(total: number, d: Sale["discount"]) {
  if (!d) return 0;
  const n =
    d.kind === "percent" ? Math.floor((total * d.value) / 100) : d.value;
  check((d.kind !== "percent" || d.value <= 100) && n <= total, "discount");
  return amount(n);
}
export const methods = [
  "cash",
  "KBZPay",
  "Wave Money",
  "AYA Pay",
  "Bank transfer",
];
export async function prepareSale(ctx: Context, c: Sale) {
  const { db, s, user, key, can, rows } = ctx;
  const pos = c.action === "sale",
    cash = c.method === "cash",
    source = pos ? "pos" : "social";
  check(!pos || c.confirmed, "confirm");
  check(pos || !c.confirmed || can("payment"), "denied");
  check(!c.confirmed || cash || c.tender === undefined);
  check(c.confirmed || c.tender === undefined);
  const [settings] = await rows(
    "select config from order_settings where store_id=$1",
    [s.id],
  );
  const configured = settings?.config.payments.find(
    (p: { id: string; enabled: boolean; type: string }) =>
      p.enabled &&
      !["cod", "pickup"].includes(p.type) &&
      c.method === "custom:" + p.id,
  );
  check(methods.includes(c.method) || configured, "payment");
  const pickup = pos || c.pickup,
    fee = pos ? 0 : c.fee;
  check(!pickup || !fee);
  const u = c.customer;
  check(!(u && c.contact));
  const [contact] = c.contact
    ? await rows(
        "select name,phone,address,town from business_contacts where store_id=$1 and id=$2 and not archived",
        [s.id, c.contact],
      )
    : [];
  check(!c.contact || contact, "missing");
  const person = contact || u;
  const customer = {
    name: person?.name || "Walk-in",
    phone: normalized(person?.phone || ""),
    town: person?.town || "",
    address: person?.address || "",
    region: "",
    notes: c.message,
    landmark: "",
    alternative: "",
    email: "",
  };
  check(
    pickup || (customer.phone && customer.address && customer.town),
    "address",
  );
  const ids = c.lines.flatMap((i) => ("variant" in i ? [i.variant] : []));
  check(new Set(ids).size === ids.length, "duplicate");
  const variants = await rows(
    `select v.id,v.product,v.data,p.data product_data,v.available from shop_balance v join shop_products p on p.id=v.product and p.store_id=v.store_id where v.store_id=$1 and v.id=any($2::uuid[]) and v.active and p.status='published' and p.approved and v.data->>'enabled'='true'`,
    [s.id, ids],
  );
  const items = c.lines.map((i) => {
    let price = 0,
      original = 0,
      name = "",
      label = "",
      tracked = false,
      product: string | undefined,
      variant: string | undefined;
    if ("variant" in i) {
      const v = variants.find((r) => r.id === i.variant);
      check(
        v &&
          v.data.availability !== "sold" &&
          (!v.data.tracked || v.available >= i.quantity),
        "stock",
      );
      original = v.data.price ?? v.product_data.price;
      check(original === i.expected, "changed");
      if (i.override !== undefined)
        check(can("override") && c.reason, "denied");
      price = i.override ?? original;
      name = v.product_data.name;
      label = v.data.label;
      tracked = v.data.tracked;
      product = v.product;
      variant = v.id;
    } else {
      check(i.cost === undefined || can("cost"), "denied");
      price = original = i.price;
      name = i.name;
      label = i.label || "";
    }
    if (i.discount) check(can("discount") && c.reason, "denied");
    const gross = amount(price * i.quantity),
      discount = reduction(gross, i.discount);
    return {
      product,
      variant,
      name,
      label,
      tracked,
      quantity: i.quantity,
      price,
      original,
      discount,
      total: gross - discount,
      available: true,
    };
  });
  if (c.discount) check(can("discount") && c.reason, "denied");
  const sum = amount(items.reduce((n, i) => n + i.total, 0)),
    off = reduction(sum, c.discount);
  let running = 0,
    allocated = 0;
  for (const i of items) {
    running += i.total;
    const share = sum
      ? Number((BigInt(running) * BigInt(off)) / BigInt(sum)) - allocated
      : 0;
    allocated += share;
    i.discount += share;
    i.total -= share;
  }
  const subtotal = sum - off,
    total = amount(subtotal + fee);
  check(total > 0, "amount");
  const tender = c.confirmed && cash ? (c.tender ?? total) : undefined;
  check(tender === undefined || tender >= total, "tender");
  const change = tender === undefined ? 0 : tender - total;
  const id = randomUUID(),
    ref = "ZS-" + randomBytes(6).toString("hex").toUpperCase();
  const method = configured?.name || c.method;
  const payment = {
    id: c.method,
    type: cash
      ? c.confirmed
        ? "cash"
        : pickup
          ? "pickup"
          : "cod"
      : configured?.type || "manual",
    name: cash
      ? c.confirmed
        ? "Cash"
        : pickup
          ? "Cash on pickup"
          : "Cash on delivery"
      : method,
    minutes: 1440,
  };
  const snapshot = {
    seller: s.display_name,
    hostname: s.hostname,
    contact: settings?.config.contact || "",
    items,
    customer,
    payment,
    delivery: {
      id: pickup ? "pickup" : "delivery",
      pickup,
      name: pickup ? "Pickup" : "Delivery",
      instructions: "",
    },
    fee,
    subtotal,
    total,
    currency: "MMK",
    terms: settings?.config.terms || "",
    cancel: true,
    adjustments: items.reduce((n, i) => n + i.discount, 0),
    detail: pos ? "Walk-in" : c.detail,
  };
  return {
    snapshot,
    source,
    pos,
    cash,
    u,
    tender,
    change,
    id,
    ref,
    items,
    total,
  };
}
export async function sell(ctx: Context, c: Sale, exchange?: string) {
  const { db, s, user, key, rows } = ctx;
  const {
    snapshot,
    source,
    pos,
    cash,
    u,
    tender,
    change,
    id,
    ref,
    items,
    total,
  } = await prepareSale(ctx, c);
  const next = {
    state: pos ? "completed" : "pending",
    payment: c.confirmed ? "paid" : cash ? "unpaid" : "awaiting",
    fulfilment: pos ? "collected" : "unfulfilled",
  };
  await rows(
    "insert into shop_orders(id,store_id,ref,principal,source,snapshot,state,payment,fulfilment) values($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [
      id,
      s.id,
      ref,
      "staff:" + id,
      source,
      snapshot,
      next.state,
      next.payment,
      next.fulfilment,
    ],
  );
  await rows("insert into business_sales values($1,$2,$3,$4,$5,$6,$7,$8,$9)", [
    s.id,
    id,
    user,
    c.contact,
    snapshot.detail,
    [c.notes, u?.notes, c.reason].filter(Boolean).join(" · "),
    tender,
    change,
    exchange,
  ]);
  for (const [n, i] of c.lines.entries())
    if ("name" in i)
      await rows(
        "update business_lines set cost=$1,private_note=$2,photo=$3 where order_id=$4 and line=$5",
        [i.cost, i.notes, i.photo, id, n],
      );
  await stock(
    db,
    s.id,
    user,
    id,
    items
      .filter((i) => i.tracked)
      .map((i) => ({ ...i, variant: i.variant!, product: i.product! }))
      .sort((a, b) => a.variant.localeCompare(b.variant)),
    false,
  );
  await record(
    db,
    s.id,
    id,
    "m:" + user,
    key,
    pos ? "counter" : "submit",
    null,
    next,
    1,
  );
  if (!exchange)
    await rows(
      "delete from business_drafts where actor=$1 and store_id=$2 and mode=$3",
      [user, s.id, c.action],
    );
  return { id, ref, total, change, source, revision: 1 };
}
export async function reverse(
  ctx: Context,
  c: Extract<Command, { action: "return" }>,
) {
  const { db, s, rows, key, user } = ctx;
  const [o] = await rows(
    "select * from shop_orders where store_id=$1 and id=$2 for update",
    [s.id, c.id],
  );
  check(o && o.revision === c.revision, "conflict");
  check(
    o.state === "completed" &&
      (o.payment === "paid" || (o.payment === "refunded" && !c.refund)),
    "transition",
  );
  const i = o.snapshot.items[c.line];
  check(
    i &&
      (c.quantity || c.refund) &&
      (!c.replacement || c.quantity) &&
      (!c.restock || c.quantity),
  );
  check(methods.includes(c.method), "payment");
  const [old] = await rows(
    "select coalesce(sum(quantity)filter(where line=$2),0) qty,coalesce(sum(refund)filter(where line=$2),0) credit,coalesce(sum(refund),0) refunded,coalesce(sum(quantity),0) units from business_returns where order_id=$1",
    [c.id, c.line],
  );
  check(
    c.quantity + Number(old.qty) <= i.quantity &&
      c.refund + Number(old.credit) <= i.total &&
      c.refund + Number(old.refunded) <= o.snapshot.total,
    "limit",
  );
  await rows(
    "insert into business_returns(store_id,order_id,operation,line,quantity,restock,refund,reason,actor) values($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [s.id, c.id, key, c.line, c.quantity, c.restock, c.refund, c.reason, user],
  );
  if (c.restock && i.tracked)
    await adjust(
      db,
      s.id,
      user,
      {
        kind: "return",
        variant: i.variant,
        quantity: c.quantity,
        reason: c.reason,
      },
      c.id,
      key,
    );
  const revision = o.revision + 1;
  if (c.refund)
    await rows(
      "insert into business_payments(store_id,order_id,revision,amount,method,actor) values($1,$2,$3,$4,$5,$6)",
      [s.id, c.id, revision, -c.refund, c.method, "m:" + user],
    );
  const full = Number(old.refunded) + c.refund === o.snapshot.total;
  const all =
    Number(old.units) + c.quantity ===
    o.snapshot.items.reduce(
      (a: number, r: { quantity: number }) => a + r.quantity,
      0,
    );
  const next = {
    state: full && all ? "returned" : o.state,
    payment: full ? "refunded" : "paid",
    fulfilment: all ? "returned" : o.fulfilment,
  };
  await rows(
    "update shop_orders set state=$1,payment=$2,fulfilment=$3,revision=$4 where id=$5",
    [next.state, next.payment, next.fulfilment, revision, c.id],
  );
  await record(
    db,
    s.id,
    c.id,
    "m:" + user,
    key,
    "lineReturn",
    { state: o.state, payment: o.payment, fulfilment: o.fulfilment },
    next,
    revision,
  );
  const replacement = c.replacement
    ? await sell(ctx, { ...c.replacement, action: "sale" }, c.id)
    : null;
  return {
    id: c.id,
    revision,
    replacement,
    difference: (replacement?.total || 0) - c.refund,
  };
}
