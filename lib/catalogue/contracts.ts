import { z } from "zod";
import { command, product, variant } from "./model";
const id = z.uuid();
const photo = z.object({ id, video: z.boolean() });
const basic = z.object({
  id,
  name: z.string(),
  slug: z.string(),
  price: z.int(),
  currency: z.literal("MMK"),
  available: z.boolean(),
  original: z.int().nullable(),
  featured: z.boolean(),
  media: z.array(photo),
});
export const publicProduct = basic
  .extend({
    description: z.string().optional(),
    category: z.string().nullable().optional(),
    tags: z.array(z.string()).optional(),
    translations: z.record(z.string(), z.string()).optional(),
    attributes: z.record(z.string(), z.string()).optional(),
    variants: z
      .array(
        z.object({
          id,
          label: z.string(),
          price: z.int(),
          image: id.nullable(),
          available: z.boolean(),
          preorder: z.boolean(),
          options: z.record(z.string(), z.string()),
        }),
      )
      .optional(),
  })
  .strict();
const group = z.object({
  id,
  name: z.string(),
  description: z.string(),
  visible: z.boolean(),
  cover: id.nullable(),
  position: z.int(),
  revision: z.int(),
});
export const catalogue = z.strictObject({
  store: id,
  products: z.array(publicProduct).max(20),
  collections: z.array(group),
  categories: z.array(
    z.object({ id: z.string(), name_en: z.string(), name_my: z.string() }),
  ),
  more: z.boolean(),
});
export type Catalogue = z.infer<typeof catalogue>;
const privateProduct = product.extend({
  ...basic.shape,
  revision: z.int(),
  status: z.string(),
  variants: z.array(
    variant.extend({
      id,
      stock: z.int(),
      available: z.int(),
      reserved: z.int(),
      lowStock: z.boolean().nullable(),
    }),
  ),
});
const inventory = z.object({
  id,
  variant: id,
  actor: id,
  kind: z.string(),
  reason: z.string(),
  quantity: z.int(),
  balance: z.int(),
  created: z.string(),
});
export const response = catalogue.extend({
  products: z.array(privateProduct),
  owner: z.boolean(),
  market: z.boolean(),
  settings: z.object({
    web: z.boolean(),
    app: z.boolean(),
    approved: z.boolean(),
    consent: z.boolean(),
    revision: z.int(),
  }),
  counts: z.record(z.string(), z.string()).optional(),
  maxVariants: z.int(),
});
export type Dashboard = z.infer<typeof response>;
export function cataloguePaths() {
  const schema = (v: z.ZodType) => {
    const s = z.toJSONSchema(v, { target: "draft-2020-12", io: "input" });
    delete s.$schema;
    return s;
  };
  const binary = { schema: { type: "string", format: "binary" } };
  const envelope = (v: z.ZodType) => ({
    "application/json": {
      schema: schema(
        z.object({
          data: v,
          meta: z.object({ requestId: id, apiVersion: z.literal("v1") }),
        }),
      ),
    },
  });
  const headers = ["X-Application-Id", "X-Native-Build"].map((name) => ({
    name,
    in: "header",
    schema: { type: "string" },
  }));
  const auth = { merchantCookie: [] };
  const failure = {
    description:
      "Unavailable, unauthorized, stale revision, invalid input or rate limit",
  };
  return {
    get: {
      operationId: "readCatalogue",
      description:
        "Tenant host or mobile identity. manage=1 requires an owner or manager session. Detail by id or slug. History by variant. Media returns bytes.",
      security: [{}, auth],
      parameters: [
        ...headers,
        ...[
          "id",
          "slug",
          "q",
          "collection",
          "category",
          "filter",
          "sort",
          "page",
          "manage",
          "history",
          "media",
          "size",
          "app",
          "build",
        ].map((name) => ({ name, in: "query", schema: { type: "string" } })),
      ],
      responses: {
        200: {
          description:
            "Public page, management view, movement history or scoped media",
          content: {
            ...envelope(z.union([catalogue, response, z.array(inventory)])),
            "image/webp": binary,
            "video/mp4": binary,
          },
        },
        206: { description: "Media byte range" },
        default: failure,
      },
    },
    post: {
      operationId: "writeCatalogue",
      description:
        "Store host and exact Origin. Idempotency-Key UUID required for JSON commands. Upload one file per multipart request.",
      security: [auth],
      parameters: [
        {
          name: "Idempotency-Key",
          in: "header",
          schema: { type: "string", format: "uuid" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: schema(command) },
          "multipart/form-data": {
            schema: {
              type: "object",
              required: ["file"],
              properties: {
                file: binary.schema,
                edit: {
                  type: "string",
                  description: "JSON rotation, crop, poster seconds",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Receipts or uploaded media",
          content: envelope(
            z.union([
              z.array(
                z.object({
                  id: id.optional(),
                  revision: z.int().optional(),
                  balance: z.int().optional(),
                  product: id.optional(),
                  slug: z.string().optional(),
                  status: z.string().optional(),
                }),
              ),
              photo,
            ]),
          ),
        },
        default: failure,
      },
    },
  };
}
