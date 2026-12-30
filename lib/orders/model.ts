import { z } from "zod";
import { enabled, requireValue as check } from "../catalogue/model";
export const flag = (name: string) =>
  enabled() && process.env[name + "_ENABLED"] === "true";
const id = z.uuid(),
  text = z.string().trim().max(500),
  name = text.min(1),
  money = z.int().min(0).max(999999999),
  rev = z.int().nonnegative();
export const config = z.strictObject({
  guest: z.boolean(),
  terms: text,
  contact: text,
  minutes: z.int().min(15).max(43200),
  cancel: z.boolean(),
  delivery: z
    .array(
      z.strictObject({
        id: name,
        name,
        enabled: z.boolean(),
        pickup: z.boolean(),
        fee: money,
        free: money,
        regions: z.array(name),
        towns: z.array(name),
        rates: z.record(name, money),
        instructions: text,
      }),
    )
    .max(25),
  payments: z
    .array(
      z.strictObject({
        id: name,
        name,
        enabled: z.boolean(),
        type: z.enum([
          "cod",
          "pickup",
          "KBZPay",
          "Wave",
          "AYA",
          "bank",
          "manual",
        ]),
        holder: text,
        account: text,
        bank: text,
        qr: id.nullable(),
        instructions: text,
        methods: z.array(name),
        evidence: z.boolean(),
        minutes: z.int().min(15).max(43200),
      }),
    )
    .max(25),
});
export type Config = z.infer<typeof config>;
export const defaults: Config = {
  guest: false,
  cancel: true,
  terms: "",
  contact: "",
  minutes: 1440,
  delivery: [],
  payments: [],
};
export const phone = (value: string) =>
  value
    .replace(/[၀-၉]/g, (d) => String(d.charCodeAt(0) - 4160))
    .replace(/[ ()-]/g, "")
    .replace(/^(?:\+?95|0095)0?/, "0");
const number = text.transform(phone).pipe(z.string().regex(/^0[1-9]\d{5,11}$/));
export const customer = z.strictObject({
  name,
  phone: number,
  region: text,
  town: text,
  address: text,
  alternative: z.union([z.literal(""), number]).default(""),
  email: z.union([z.literal(""), z.email()]).default(""),
  landmark: text.default(""),
  notes: text,
  preferred: text.default(""),
});
const item = z.strictObject({
  product: id,
  variant: id,
  quantity: z.int().min(1).max(99),
});
const checkout = {
  customer,
  delivery: name,
  payment: name,
  buy: item.optional(),
  save: z.boolean().default(false),
};
export const operations = [
  "accept",
  "reject",
  "cancel",
  "request",
  "prepare",
  "dispatch",
  "ready",
  "deliver",
  "collect",
  "fail",
  "return",
  "approve",
  "decline",
  "cash",
  "refund",
  "complete",
  "note",
  "submitEvidence",
  "expire",
] as const;
export const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.enum([
      "cart",
      "clear",
      "settings",
      "qr",
      "forget",
      "test",
      "forgetAddress",
    ]),
  }),
  z.strictObject({
    action: z.enum(["add", "set"]),
    ...item.shape,
    quantity: z.int().min(0).max(99),
  }),
  z.strictObject({ action: z.literal("configure"), revision: rev, config }),
  z.strictObject({ action: z.literal("quote"), ...checkout }),
  z.strictObject({
    action: z.literal("submit"),
    ...checkout,
    consent: z.literal(true),
    quote: name,
  }),
  z.strictObject({
    action: z.enum([
      "detail",
      "inspect",
      "reorder",
      "recover",
      "image",
      "proof",
    ]),
    id,
  }),
  z.strictObject({
    action: z.enum(["history", "inbox"]),
    page: rev.max(5000).default(0),
    search: text.default(""),
    filter: text.default(""),
    delivery: text.default(""),
    payment: text.default(""),
    sort: z.enum(["new", "old"]).default("new"),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
  }),
  z.strictObject({
    action: z.literal("alerts"),
    events: z.array(z.enum(["new", "payment", "cancel"])),
    lang: z.enum(["my", "en"]),
  }),
  z.strictObject({
    action: z.literal("change"),
    id,
    revision: rev,
    operation: z.enum(operations),
    note: text.default(""),
  }),
]);
export type Command = z.infer<typeof command>;
export type Line = z.infer<typeof item> & { addedPrice?: number };
export function merge(items: Line[], line: Line, add = true) {
  const old = items.find((i) => i.variant === line.variant);
  check(!old || old.product === line.product);
  const quantity = line.quantity + (add && old ? old.quantity : 0);
  const next = items.filter((i) => i.variant !== line.variant);
  if (quantity) {
    const { addedPrice, ...identity } = line;
    const parsed: Line = item.parse({ ...identity, quantity });
    const price = old?.addedPrice ?? addedPrice;
    if (price !== undefined) parsed.addedPrice = price;
    next.push(parsed);
  }
  check(next.length <= 40);
  return next;
}
export type Status = { state: string; payment: string; fulfilment: string };
export function transitions(
  s: Status,
  pickup: boolean,
  canCancel: boolean,
  manager: boolean,
  customer = false,
) {
  const { state: o, payment: p, fulfilment: f } = s,
    paid = p === "paid",
    cash = p === "unpaid",
    pending = o === "pending",
    open = pending || o === "confirmed",
    early = ["unfulfilled", "preparing", "ready", "failed"].includes(f);
  const next: Record<string, Status> = {};
  function add(key: string, state = o, payment = p, fulfilment = f) {
    next[key] = { state, payment, fulfilment };
  }
  const stop = (k: string, state = k) =>
    add(k, state, paid ? "refundPending" : p);
  if (customer) {
    if (pending && canCancel && !paid && p !== "submitted")
      stop("cancel", "cancelled");
    else if (open && early) add("request");
    if (
      open &&
      ["awaiting", "declined"].includes(p) &&
      flag("PAYMENT_EVIDENCE")
    )
      add("submitEvidence", o, "submitted");
    return next;
  }
  add("note");
  if (manager) {
    if (p === "refundPending") add("refund", o, "refunded");
    if (open && early) stop("cancel", "cancelled");
    if (pending) stop("reject", "rejected");
    if (open && p === "submitted") {
      add("approve", o, "paid");
      add("decline", o, "declined");
    }
    if (open && ["awaiting", "declined"].includes(p)) add("approve", o, "paid");
    if (o === "confirmed" && cash) add("cash", o, "paid");
    if (pending) add("accept", "confirmed");
    if (
      (o === "confirmed" || o === "completed") &&
      ["delivered", "collected", "failed"].includes(f)
    )
      add("return", "returned", paid ? "refundPending" : p, "returned");
    if (o === "confirmed" && paid && ["delivered", "collected"].includes(f))
      add("complete", "completed");
  }
  if (o === "confirmed" && (cash || paid)) {
    const step = (k: string, v: string) => add(k, o, p, v);
    if (f === "unfulfilled") step("prepare", "preparing");
    if (f === "preparing" || f === "failed")
      pickup ? step("ready", "ready") : step("dispatch", "dispatched");
    if (f === "ready") step("collect", "collected");
    if (f === "dispatched") {
      step("deliver", "delivered");
      step("fail", "failed");
    }
  }
  return next;
}
export const request = z.strictObject({
  command: z.union([
    command,
    z.strictObject({
      action: z.literal("login"),
      email: z.email(),
      password: z.string().max(128),
    }),
  ]),
  image: z.string().optional(),
});
const orderRow = z.object({
  id,
  ref: name,
  state: name,
  payment: name,
  fulfilment: name,
});
const snapshot = z
  .object({
    items: z.array(item.loose()),
    total: z.int(),
    subtotal: z.int(),
    fee: z.int(),
    currency: z.literal("MMK"),
    seller: name,
  })
  .loose();
// Staff-entered order details can include unlisted lines and bulk quantities.
// Keep checkout inputs, cart responses and customer quotes catalogue-only.
const inspectedSnapshot = snapshot.extend({
  items: z.array(
    z.union([
      item.extend({ quantity: z.int().min(1).max(9999) }).loose(),
      z
        .object({
          name,
          price: z.int().positive(),
          quantity: z.int().min(1).max(9999),
          tracked: z.literal(false),
        })
        .loose(),
    ]),
  ),
});
export const response = z.union([
  orderRow
    .extend({
      snapshot: inspectedSnapshot,
      revision: rev,
      actions: z.array(name),
      timeline: z.array(z.object({ action: name }).loose()),
    })
    .loose(),
  z.object({
    orders: z.array(orderRow.loose()),
    more: z.boolean(),
    delivery: z.array(z.object({ id: name, name })).optional(),
    payments: z.array(z.object({ id: name, name })).optional(),
  }),
  z.object({ quote: name, snapshot }),
  z
    .object({
      items: z.array(item.loose()),
      subtotal: z.int(),
      guest: z.boolean(),
      config,
    })
    .loose(),
  z.object({ config, revision: rev }).loose(),
  z.strictObject({ id, ref: name }),
  orderRow.omit({ ref: true }).strict(),
  z.strictObject({ ok: z.literal(true) }),
  z.strictObject({ count: rev }),
  z.strictObject({ asset: id }),
  z.strictObject({ revision: rev }),
  z.strictObject({ image: z.string() }),
]);

// Callers must resolve product ownership from the catalogue before grouping.
export function groupBaskets(
  rows: ReadonlyArray<{ store: string; line: Line }>,
) {
  const groups = new Map<string, Line[]>();
  for (const { store, line } of rows) {
    groups.set(store, merge(groups.get(store) || [], line));
  }
  return groups;
}
