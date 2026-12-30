import { z } from "zod";
import { command as business } from "../business/model";
import { command as catalogue } from "../catalogue/model";
import { filters } from "../catalogue/read";
import { command as orders } from "../orders/model";
import { action as imports } from "../imports/schema";
const id = z.uuid(),
  text = z.string(),
  num = z.int(),
  revision = num.nonnegative(),
  page = revision.default(0);
export const inbox = z.strictObject({
  action: z.literal("inbox"),
  page,
  search: text.max(500).optional(),
  filter: text.max(500).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  payment: text.optional(),
  delivery: text.optional(),
});
const only = <T extends string>(action: T) =>
  z.strictObject({ action: z.literal(action) });
export const nativeRequests = {
  estimate: z.union(
    business.options.filter((o) =>
      ["sale", "order"].some((a) => o.shape.action.safeParse(a).success),
    ),
  ),
  business,
  catalogue,
  orders: z.union([
    inbox,
    only("settings"),
    z.strictObject({ action: z.enum(["inspect", "proof"]), id }),
    ...orders.options.filter((o) =>
      ["configure", "change", "alerts"].some(
        (v) => o.shape.action.safeParse(v).success,
      ),
    ),
  ]),
  products: filters.strict().extend({ action: z.literal("list") }),
  movements: z.strictObject({ action: z.literal("history"), id }),
  imports: z.union([
    imports,
    z.strictObject({ action: z.literal("history"), id: id.optional() }),
  ]),
  store: z.union([
    only("read"),
    z.strictObject({
      action: z.literal("settings"),
      locale: z.enum(["my", "en"]),
      description: text.max(500),
      accent: text.regex(/^#[0-9a-f]{6}$/i),
    }),
    z.strictObject({
      action: z.literal("member"),
      member: z.strictObject({
        user: id,
        role: z.enum(["STAFF", "MANAGER", "FULFILMENT", "VIEWER"]),
        status: z.enum(["ACTIVE", "SUSPENDED", "REVOKED"]),
      }),
    }),
  ]),
  preview: z.strictObject({ action: z.literal("card"), id }),
};
export const nativeDomain = z.enum([
  ...Object.keys(nativeRequests),
  "upload",
  "attachment",
]);
const row = z.looseObject({ id }),
  obj = z.record(z.string(), z.unknown()),
  ref = z.looseObject({ id, ref: text }),
  saved = z.looseObject({ id, revision }),
  sale = saved.extend({ ref: text, total: num, change: num, source: text });
const named = row.extend({ name: text }),
  txn = ref.extend({ state: text }),
  arr = z.array(obj);
export const nativeResults: Record<string, z.ZodType> = {
  "business.context": z.looseObject({
    store: id,
    seller: text,
    role: text,
    capabilities: z.array(text),
    today: text,
    scope: text,
    methods: arr,
    categories: arr,
  }),
  "business.search": z.array(
    z.looseObject({
      variant: id,
      product: id,
      name: text,
      label: text,
      price: text,
      tracked: z.boolean(),
      live: z.boolean(),
    }),
  ),
  "estimate.sale": z.object({
    total: num,
    change: num,
    discount: num,
    fee: num,
  }),
  "estimate.order": z.object({
    total: num,
    change: num,
    discount: num,
    fee: num,
  }),
  "business.sale": sale,
  "business.order": sale,
  "business.recover": obj,
  "business.report": z.looseObject({
    from: text,
    to: text,
    totals: obj,
    channels: arr,
    payments: arr,
    products: arr,
    estimate: obj.optional(),
  }),
  "business.transactions": z.array(txn),
  "business.receipt": txn.extend({
    snapshot: obj,
    revision,
    returned: arr,
    collected: text,
    refunded: text,
  }),
  "business.contacts": z.array(named),
  "business.customer": named.extend({ orders: arr }),
  "business.contact": saved,
  "business.expenses": z.array(row),
  "business.expense": saved,
  "business.staff": z.array(named),
  "business.access": saved,
  "business.cost": saved,
  "business.cash": z.looseObject({ net: num, history: arr, moves: arr }),
  "business.close": saved.extend({ expected: num, difference: num }),
  "business.move": row,
  "business.return": saved.extend({ difference: num }),
  "business.history": arr,
  "business.draft": obj,
  "orders.inbox": z.looseObject({ orders: z.array(txn), more: z.boolean() }),
  "orders.inspect": txn.extend({
    snapshot: obj,
    actions: z.array(text),
    timeline: arr,
    revision,
  }),
  "orders.settings": z.looseObject({ config: obj, revision }),
  "orders.change": row.extend({ state: text, payment: text, fulfilment: text }),
  "orders.alerts": z.looseObject({ ok: z.boolean() }),
  "orders.proof": z.object({ image: text }),
  "orders.configure": z.object({ revision }),
  "products.list": z.looseObject({
    products: z.array(named),
    collections: arr,
    categories: arr,
    more: z.boolean(),
  }),
  "imports.history": z.looseObject({
    jobs: arr,
    enabled: z.boolean(),
    simulation: z.boolean(),
  }),
  "imports.submit": row.extend({ state: text }),
  "imports.draft": z.object({ product: id }),
  "imports.pair": z.object({ link: text }),
  "preview.card": z.object({ image: text }),
  "movements.history": arr,
  "upload.file": row.extend({ video: z.boolean() }),
  "attachment.file": row.extend({ video: z.boolean() }),
  "catalogue.save": z.array(saved),
  "catalogue.bulk": z.array(saved),
  "catalogue.adjust": z.array(row),
  "catalogue.channels": arr,
  "catalogue.collection": arr,
  "store.read": z.object({
    store: obj,
    permissions: z.array(text),
    members: arr,
  }),
};
