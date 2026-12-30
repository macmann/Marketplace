import { pool } from "../db";
import type { PoolClient } from "pg";
import { eligibleStore } from "../commerce/stores";
import { enabled, maxVariants, requireValue as check } from "./model";
import { z } from "zod";
export type Channel = "web" | "app" | "market" | "manage";
export const audience = (channel: Channel) => {
  if (channel === "manage") return "TRUE";
  const published = `p.status='published' AND p.approved AND (p.data->'channels'->>'${channel}')::boolean`;
  if (channel === "market")
    return `${published} AND NOT p.market_hold AND p.store_id IN (SELECT s.id ${eligibleStore} AND d.is_primary AND s.marketplace_visible AND s.catalogue_opt_in IS NOT NULL)
 AND p.category IN (SELECT id FROM categories WHERE enabled)
 AND (p.store_id,p.media[1]) IN (SELECT store_id,id FROM shop_media)`;
  return `${published} AND EXISTS(SELECT 1 ${eligibleStore} AND s.id=p.store_id AND ${channel === "app" ? "s.catalogue_app" : "s.catalogue_web"})`;
};
const live = `v.data->>'enabled'='true' AND v.data->>'availability'<>'sold' AND (v.data->>'tracked'='false' OR v.available>0)`;
export const filters = z.object({
  id: z.uuid().optional(),
  slug: z.string().max(120).optional(),
  q: z.string().max(80).default(""),
  collection: z.uuid().optional(),
  category: z.string().max(120).optional(),
  sort: z.enum(["price", "high", "new", "recent", "display"]).optional(),
  filter: z
    .enum([
      "available",
      "sold",
      "low",
      "draft",
      "published",
      "unpublished",
      "archived",
      "featured",
      "all",
    ])
    .default("all"),
  page: z.coerce.number().int().min(0).max(5000).default(0),
});
export async function list(
  store: string,
  channel: Channel,
  input: unknown,
  db: Pick<PoolClient, "query"> = pool,
) {
  check(enabled());
  const f = filters.parse(input),
    privateView = channel === "manage",
    detail = !!(f.slug || f.id);
  const params: unknown[] = [store];
  const bind = (a: unknown) => "$" + params.push(a);
  const where = ["p.store_id=$1", audience(channel)];
  if (f.id) where.push("p.id=" + bind(f.id));
  if (f.slug) where.push("p.slug=" + bind(f.slug));
  if (f.collection)
    where.push(
      bind(f.collection) +
        "=ANY(p.collections) AND EXISTS(SELECT FROM shop_collections WHERE store_id=$1 AND id=$" +
        params.length +
        (privateView ? "" : " AND visible") +
        ")",
    );
  if (f.category) where.push("p.category=" + bind(f.category));
  if (f.q) {
    const q = bind("%" + f.q.toLowerCase().replace(/[\\%_]/g, "\\$&") + "%");
    where.push(
      `(lower(p.data->>'name') LIKE ${q} ${privateView ? "OR lower(p.data->>'sku') LIKE " + q + " OR EXISTS(SELECT FROM shop_variants vs WHERE vs.product=p.id AND vs.active AND lower(vs.data->>'sku') LIKE " + q + ")" : ""})`,
    );
  }
  if (["draft", "published", "archived", "unpublished"].includes(f.filter))
    where.push("p.status=" + bind(f.filter));
  if (f.filter === "featured") where.push("p.data->>'featured'='true'");
  if (f.filter === "available" || f.filter === "sold")
    where.push(
      (f.filter === "sold" ? "NOT " : "") +
        `EXISTS(SELECT FROM shop_balance v WHERE v.product=p.id AND v.active AND ${live})`,
    );
  const low =
    "v.data->>'tracked'='true' AND v.available<=(v.data->>'low')::int";
  if (f.filter === "low") {
    check(privateView);
    where.push(
      `EXISTS(SELECT FROM shop_balance v WHERE v.product=p.id AND v.active AND ${low})`,
    );
  }
  const order = {
    price: "(data->>'price')::bigint",
    high: "(data->>'price')::bigint DESC",
    new: "published DESC NULLS LAST",
    recent: "updated DESC",
    display:
      "(data->>'featured')::boolean DESC,(data->>'position')::int,published DESC",
  }[f.sort ?? (privateView ? "recent" : "display")];
  const rows = (
    await db.query(
      `SELECT p.*, (SELECT jsonb_agg(jsonb_build_object('id',v.id,'data',v.data,'stock',v.stock,'available',v.available,'reserved',v.reserved,'live',${live},'low',${low}) ORDER BY v.position) FROM shop_balance v WHERE v.product=p.id AND v.active ${privateView ? "" : "AND v.data->>'enabled'='true'"}) variants,
 (SELECT array_agg(m.id) FROM shop_media m WHERE m.store_id=$1 AND m.id=ANY(p.media) AND video) videos
 FROM (SELECT * FROM shop_products p WHERE ${where.join(" AND ")} ORDER BY ${order},id LIMIT 21 OFFSET ${f.page * 20}) p ORDER BY ${order},id`,
      params,
    )
  ).rows;
  if (detail) check(rows.length, "missing");
  const products = rows.slice(0, 20).map((r) => {
    const d = r.data;
    const variants = r.variants || [];
    const summary = {
      id: r.id,
      slug: r.slug,
      name: d.name,
      price: d.price,
      currency: "MMK",
      original: d.original ?? null,
      featured: d.featured,
      available: variants.some((v: { live: boolean }) => v.live),
      media: (detail || privateView ? r.media : r.media.slice(0, 1)).map(
        (id: string) => ({ id, video: !!r.videos?.includes(id) }),
      ),
    };
    if (privateView)
      return {
        ...summary,
        ...d,
        revision: r.revision,
        category: r.category,
        collections: r.collections,
        status: r.status,
        variants: variants.map((v: typeof r) => ({
          ...v.data,
          id: v.id,
          stock: v.stock,
          reserved: v.reserved,
          available: v.available,
          lowStock: v.low,
        })),
      };
    if (!detail) return summary;
    return {
      ...summary,
      description: d.description,
      translations: d.translations,
      category: r.category,
      attributes: d.attributes,
      tags: d.tags,
      variants: variants.map((v: typeof r) => ({
        id: v.id,
        label: v.data.label,
        options: v.data.options,
        image: v.data.image ?? null,
        price: v.data.price ?? d.price,
        available: v.live,
        preorder: v.live && v.data.availability === "preorder",
      })),
    };
  });
  const collections = detail
    ? []
    : (
        await db.query(
          "SELECT id,name,description,cover,position,visible,revision FROM shop_collections WHERE store_id=$1 " +
            (privateView
              ? ""
              : "AND visible AND EXISTS(SELECT FROM stores WHERE id=$1 AND " +
                (channel === "app" ? "catalogue_app" : "catalogue_web") +
                ")") +
            " ORDER BY position,id LIMIT 100",
          [store],
        )
      ).rows;
  const categories = detail
    ? []
    : (
        await db.query(
          "SELECT id,name_en,name_my FROM categories WHERE enabled ORDER BY position,id LIMIT 200",
        )
      ).rows;
  const counts =
    privateView && !detail
      ? (
          await db.query(
            `SELECT count(*) total,count(*) FILTER(WHERE status='published') published,count(*) FILTER(WHERE status='draft') draft,count(*) FILTER(WHERE NOT EXISTS(SELECT FROM shop_balance v WHERE v.product=p.id AND v.active AND ${live})) sold,count(*) FILTER(WHERE EXISTS(SELECT FROM shop_balance v WHERE v.product=p.id AND v.active AND ${low})) low FROM shop_products p WHERE store_id=$1 AND status<>'archived'`,
            [store],
          )
        ).rows[0]
      : undefined;
  const settings = privateView
    ? (
        await db.query(
          "SELECT marketplace_visible AS approved,catalogue_opt_in IS NOT NULL AS consent,catalogue_web AS web,catalogue_app AS app,catalogue_revision AS revision FROM stores WHERE id=$1",
          [store],
        )
      ).rows[0]
    : undefined;
  return {
    store,
    products,
    more: rows.length > 20,
    collections,
    categories,
    counts,
    settings,
    market: settings?.approved && settings?.consent,
    maxVariants: privateView ? maxVariants() : undefined,
  };
}
