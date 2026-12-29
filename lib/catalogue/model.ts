import { z } from "zod";
export const enabled = () =>
  process.env.CATALOGUE_ENABLED === "true" &&
  process.env.WHITE_LABEL_ENABLED === "true";
export function limit(key: string, fallback: number, max: number) {
  const v = Number(process.env["CATALOGUE_" + key]);
  return Number.isSafeInteger(v) && v > 0 ? Math.min(max, v) : fallback;
}
export const maxVariants = () => limit("VARIANTS", 40, 100);
const money = z.int().min(0).max(999999999999);
const text = z.string().trim().max(120),
  id = z.uuid(),
  revision = z.int().positive(),
  count = z.int().min(0).max(100000000);
const fields = z
  .record(z.string().trim().min(1).max(40), text)
  .refine((a) => Object.keys(a).length <= 16);
export const variant = z.strictObject({
  id: id.optional(),
  label: text.default(""),
  options: fields.default({}),
  price: money.nullish(),
  sku: text.default(""),
  image: id.nullish(),
  enabled: z.boolean().default(true),
  availability: z.enum(["available", "sold", "preorder"]).default("available"),
  tracked: z.boolean().default(false),
  initial: count.default(0),
  low: count.nullish(),
});
const channels = z.strictObject({
  web: z.boolean(),
  app: z.boolean(),
  market: z.boolean(),
});
export const product = z.strictObject({
  name: text.default(""),
  description: z.string().trim().max(3000).default(""),
  price: money.default(0),
  original: money.nullish(),
  cost: money.nullish(),
  sku: text.default(""),
  category: z.string().max(100).nullish(),
  collections: z.array(id).max(20).default([]),
  tags: z.array(text).max(20).default([]),
  attributes: fields.default({}),
  translations: z
    .strictObject({ en: text.optional(), my: text.optional() })
    .default({}),
  media: z.array(id).max(12).default([]),
  variants: z
    .array(variant)
    .min(1)
    .max(100)
    .default([variant.parse({})]),
  featured: z.boolean().default(false),
  position: count.default(0),
  channels: channels.default({ web: true, app: true, market: false }),
  source: z
    .strictObject({
      type: z.enum(["manual", "import"]),
      caption: z.string().max(4000).optional(),
      reference: text.optional(),
    })
    .default({ type: "manual" }),
});
const ref = { id, revision };
export const move = z.strictObject({
  variant: id,
  kind: z.enum([
    "receive",
    "correction",
    "damage",
    "sale",
    "reserve",
    "release",
    "confirm",
    "return",
  ]),
  quantity: count.positive(),
  reason: text.min(1),
  reservation: id.optional(),
  decrease: z.boolean().optional(),
});
export const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("channels"),
    revision,
    web: z.boolean(),
    app: z.boolean(),
    optIn: z.boolean(),
  }),
  z.strictObject({
    action: z.literal("save"),
    id: id.optional(),
    revision: revision.optional(),
    publish: z.boolean(),
    reviewed: z.boolean().optional(),
    product,
  }),
  z.strictObject({
    action: z.literal("bulk"),
    items: z.array(z.strictObject(ref)).min(1).max(40),
    operation: z.enum([
      "publish",
      "unpublish",
      "archive",
      "restore",
      "available",
      "sold",
      "duplicate",
    ]),
  }),
  z.strictObject({ action: z.literal("adjust"), move }),
  z.strictObject({
    action: z.literal("collection"),
    id: id.optional(),
    revision: revision.optional(),
    name: text.min(1),
    description: z.string().max(500).default(""),
    visible: z.boolean(),
    cover: id.nullish(),
    position: count,
  }),
]);
export type ProductInput = z.input<typeof product>;
export type Movement = z.infer<typeof move>;
export type Command = z.input<typeof command>;
export function requireValue(value: unknown, code = "invalid"): asserts value {
  if (!value) throw Error(code);
}
