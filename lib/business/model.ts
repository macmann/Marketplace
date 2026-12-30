import { z } from "zod";
import { flag } from "../orders/model";
export const enabled = () => flag("POS_LITE") && flag("ORDER_MANAGEMENT");
export const social = [
  "Facebook",
  "Messenger",
  "TikTok",
  "Telegram",
  "Viber",
  "WhatsApp",
  "Telephone",
  "Walk-in",
  "Other",
] as const;
const id = z.uuid(),
  revision = z.int().nonnegative(),
  text = z.string().trim().max(500),
  name = text.min(1).max(120),
  money = z.int().min(0).max(999999999999),
  day = z.iso.date();
const photo = z
  .string()
  .max(240000)
  .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/)
  .optional();
const discount = z.strictObject({
  kind: z.enum(["fixed", "percent"]),
  value: money,
});
const line = z.strictObject({
  quantity: z.int().min(1).max(9999),
  discount: discount.optional(),
});
const lines = z
  .array(
    z.union([
      line.extend({ variant: id, expected: money, override: money.optional() }),
      line.extend({
        name,
        label: text.optional(),
        price: money.positive(),
        cost: money.optional(),
        notes: text.optional(),
        photo,
      }),
    ]),
  )
  .min(1)
  .max(80);
const person = {
  name,
  phone: text.default(""),
  address: text.default(""),
  town: text.default(""),
  notes: text.default(""),
};
const sale = {
  lines,
  method: name,
  tender: money.optional(),
  confirmed: z.boolean(),
  reason: text.default(""),
  discount: discount.optional(),
  contact: id.optional(),
  notes: text.default(""),
  message: text.default(""),
};
const pagination = {
  page: z.int().min(0).max(5000).default(0),
  q: text.default(""),
};
const period = { from: day, to: day };
export const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("context") }),
  z.strictObject({
    action: z.literal("search"),
    ...pagination,
    category: text.optional(),
    sort: z.enum(["recent", "frequent", "name"]).default("name"),
  }),
  z.strictObject({
    action: z.literal("sale"),
    customer: z.strictObject(person).optional(),
    ...sale,
  }),
  z.strictObject({
    action: z.literal("order"),
    ...sale,
    detail: z.enum(social),
    customer: z.strictObject(person).optional(),
    pickup: z.boolean(),
    fee: money,
  }),
  z.strictObject({ action: z.literal("contacts"), ...pagination }),
  z.strictObject({ action: z.literal("customer"), id, ...pagination }),
  z.strictObject({
    action: z.literal("contact"),
    ...person,
    id: id.optional(),
    revision,
    archived: z.boolean().default(false),
  }),
  z.strictObject({ action: z.literal("transactions"), ...pagination }),
  z.strictObject({ action: z.literal("receipt"), id }),
  z.strictObject({
    action: z.literal("cost"),
    id,
    revision,
    cost: money.nullable(),
  }),
  z.strictObject({
    action: z.literal("return"),
    id,
    revision,
    line: z.int().nonnegative(),
    quantity: z.int().nonnegative(),
    restock: z.boolean(),
    refund: money,
    method: name,
    reason: name,
    replacement: z.strictObject(sale).optional(),
  }),
  z.strictObject({
    action: z.literal("expense"),
    id: id.optional(),
    revision,
    day,
    category: name,
    description: text,
    amount: money.positive(),
    method: name,
    photo,
    void: z.boolean().default(false),
    reason: text.default(""),
  }),
  z.strictObject({ action: z.literal("expenses"), ...period, ...pagination }),
  z.strictObject({ action: z.literal("staff") }),
  z.strictObject({
    action: z.literal("access"),
    id,
    revision,
    preset: z.enum(["cashier", "report", "none"]),
    reason: name,
  }),
  z.strictObject({
    action: z.literal("report"),
    ...period,
    export: z.boolean().default(false),
  }),
  z.strictObject({ action: z.literal("cash"), day }),
  z.strictObject({
    action: z.literal("move"),
    day,
    amount: money.positive(),
    withdraw: z.boolean(),
    reason: name,
  }),
  z.strictObject({
    action: z.literal("close"),
    day,
    opening: money,
    counted: money,
    notes: text,
    revision,
    expected: z.int(),
  }),
  z.strictObject({
    action: z.literal("draft"),
    mode: z.enum(["sale", "order"]),
    body: z.string().max(500000).optional(),
  }),
  z.strictObject({ action: z.literal("recover"), operation: id }),
  z.strictObject({ action: z.literal("history"), id }),
]);
export type Command = z.infer<typeof command>;
export type Sale = Extract<Command, { action: "sale" | "order" }>;
export const write = new Set([
  "sale",
  "order",
  "return",
  "cost",
  "close",
  "access",
  "expense",
  "contact",
  "move",
]);
export const rights: Record<string, string[]> = {
  cashier: [
    "sale",
    "order",
    "search",
    "receipt",
    "transactions",
    "draft",
    "contacts",
    "customer",
    "contact",
  ],
  report: ["report", "export"],
  FULFILMENT: ["fulfil"],
  none: [],
};
const admin = [
  ...rights.cashier,
  ...rights.report,
  "cost",
  "return",
  "close",
  "move",
  "cash",
  "expenses",
  "expense",
  "history",
  "fulfil",
  "inventory",
  "payment",
  "discount",
  "override",
  "cancel",
  "evidence",
  "products",
];
rights.MANAGER = admin;
rights.OWNER = [...admin, "staff", "access"];
