import { eligible } from "@/lib/market/search";
import { flag } from "@/lib/orders/model";
import type { MetadataRoute } from "next";
import { query } from "@/lib/db";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL || "http://localhost:3000";
  const ls = await query(
    "SELECT l.id,l.updated_at FROM listings l JOIN users u ON u.id=l.seller_id JOIN categories c ON c.id=l.category_id WHERE l.status='ACTIVE' AND l.expires_at>now() AND NOT u.suspended AND category_visible(l.category_id) ORDER BY l.updated_at DESC LIMIT 10000",
  );
  const market = flag("MARKETPLACE")
    ? await query(`with visible as materialized(select p.id,p.store_id,p.category from shop_products p where ${eligible})
  (select '/shop/'||id path from visible order by id limit 35000)
  union all (select '/shops/'||slug from stores where id in(select store_id from visible) order by slug limit 3000)
  union all (select distinct '/shop?category='||category from visible limit 1000)`)
    : [];
  return [
    ...market.map((r) => ({ url: base + r.path })),
    { url: base },
    { url: base + "/free" },
    ...ls.map((l) => ({
      url: base + "/listing/" + l.id,
      lastModified: l.updated_at,
    })),
  ];
}
