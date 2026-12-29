import { z } from "zod";
import { enabled } from "../catalogue/model";
export const gate = () =>
  enabled() && process.env.PRODUCT_IMPORTS_ENABLED === "true";
export const simulation = () =>
  process.env.IMPORT_SIMULATION === "true" &&
  process.env.PLATFORM_ROOT_DOMAIN === "localhost";
const n = (max: number, d: number, min = 1) =>
  z.int().min(min).max(max).default(d);
const model = z.string().regex(/^[a-zA-Z0-9._:-]{1,120}$/);
export const config = z.strictObject({
  enabled: z.boolean().default(false),
  provider: z.enum(["simulation", "openai"]).default("simulation"),
  text: model.default("gpt-4o-mini"),
  vision: model.default("gpt-4o-mini"),
  speech: model.default("gpt-4o-mini-transcribe"),
  images: z.boolean().default(true),
  audio: z.boolean().default(false),
  frames: n(8, 3, 0),
  resolution: n(1024, 512, 128),
  seconds: n(60, 30),
  audioSeconds: n(60, 20),
  mb: n(24, 16),
  photos: n(8, 4),
  characters: n(4000, 3000),
  timeout: n(90, 30),
  products: n(8, 4),
  retries: n(4, 2, 0),
  backlog: n(5000, 100),
  quote: model.default("example-v1"),
  daily: n(1e9, 200000, 0),
  monthly: n(1e10, 2000000, 0),
  quota: n(10000, 50, 0),
  warning: n(100, 80),
  textCost: n(1e7, 1000),
  imageCost: n(1e7, 500),
  secondCost: n(1e6, 100),
  audioBudget: n(1e7, 3000, 0),
  telegram: z.boolean().default(false),
  bot: model.default("ZaySineTestBot"),
  downloadMB: n(20, 16),
  translate: z.boolean().default(false),
});
export type Config = z.infer<typeof config>;
const s = z.string().max(120),
  price = z.int().positive().max(999999999999).nullable();
export const item = z.strictObject({
  name: s,
  originalName: s,
  description: z.string().max(1500),
  short: s,
  price,
  original: price,
  currency: z.enum(["MMK", "unknown"]),
  category: s,
  brand: s,
  colour: z.array(s).max(10),
  size: z.array(s).max(10),
  material: s,
  style: s,
  weight: s,
  pack: s,
  volume: s,
  model: s,
  attributes: z
    .array(z.strictObject({ key: z.string().min(1).max(40), value: s }))
    .max(8),
  variants: z.array(z.strictObject({ label: s, price })).max(40),
  tags: z.array(s).max(12),
  cover: z.int().min(0).max(11).nullable(),
  collection: s,
  language: z.enum(["my", "en", "mixed", "unknown"]),
  missing: z.array(s).max(20),
  conflicts: z.array(s).max(20),
  evidence: z
    .array(
      z.strictObject({
        field: s,
        origin: z.enum([
          "caption",
          "packaging",
          "speech",
          "visual",
          "generated",
          "unknown",
          "conflict",
        ]),
        quote: s,
        confidence: z.number().min(0).max(1),
      }),
    )
    .max(40),
});
export const extraction = z.strictObject({
  version: z.literal(1),
  relationship: z.enum(["single", "views", "variants", "multiple", "unclear"]),
  items: z.array(item).min(1).max(8),
});
export type Item = z.infer<typeof item>;
export type Extraction = z.infer<typeof extraction>;
const id = z.uuid(),
  media = z.array(id).max(12),
  caption = z.string().max(4000);
export const source = z.strictObject({
  caption,
  media,
  reference: z.union([
    z.literal(""),
    z
      .url({
        protocol: /^https$/,
        hostname:
          /^(?:[\w-]+\.)*(?:facebook\.com|fb\.watch|tiktok\.com|instagram\.com)$/i,
      })
      .max(500)
      .refine((v) => !new URL(v).username && !new URL(v).password),
  ]),
  consent: z.literal(true),
});
export const action = z.discriminatedUnion("action", [
  source.extend({ action: z.literal("submit") }),
  z.strictObject({
    action: z.enum([
      "retry",
      "cancel",
      "delete",
      "separate",
      "manual",
      "regenerate",
    ]),
    id,
  }),
  z.strictObject({ action: z.literal("clarify"), id, caption }),
  z.strictObject({
    action: z.literal("draft"),
    id,
    slot: z.int().min(0).max(7),
    media,
    merge: z.boolean().optional(),
    name: s.optional(),
    price: price.optional(),
    description: z.string().max(1500).optional(),
  }),
  z.strictObject({
    action: z.enum(["pair", "confirm", "disconnect", "revoke"]),
  }),
]);
export type Action = z.infer<typeof action>;
export const reply = z.object({
  data: z.object({
    enabled: z.boolean().optional(),
    telegram: z.boolean().optional(),
    simulation: z.boolean().optional(),
    link: z
      .union([
        z.string(),
        z.object({
          chat: z.string().nullable(),
          pending: z.string().nullable(),
          active: z.boolean(),
        }),
      ])
      .optional(),
    id: id.optional(),
    state: z.string().optional(),

    duplicate: z.boolean().optional(),
    product: id.optional(),
    video: z.boolean().optional(),
    jobs: z
      .array(
        z.object({
          id,
          state: z.string(),
          source: z.string(),
          title: z.string(),
        }),
      )
      .optional(),
    job: z
      .object({
        id,
        state: z.string(),
        media,
        caption,
        reference: z.string(),
        source: z.string(),
        warning: z.string().nullable(),
        provider: z.string().nullable(),
        drafts: z.array(z.object({ product: id, slot: z.int() })),
        match: z
          .object({
            id,
            revision: z.int(),
            name: z.string(),
            price: z.string(),
          })
          .optional(),
        suggestions: extraction.nullable(),
      })
      .optional(),
  }),
  meta: z.object({ requestId: id, apiVersion: z.literal("v1") }),
});
