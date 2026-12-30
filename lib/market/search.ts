import { query } from "../db";
import { audience } from "../catalogue/read";
import { flag } from "../orders/model";
import { z } from "zod";
export const normalize = (s: string) =>
  s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[၀-၉]/g, (d) => String(d.charCodeAt(0) - 4160))
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
export const eligible = audience("market");
export const image = (store: string, id: string, size = "card") =>
  "/api/market?store=" + store + "&asset=" + id + "&size=" + size;
export type Filter = Record<string, string | undefined>;
export async function search(
  f: Filter = {},
  mode: "shops" | "products" = "products",
  ids?: string[],
  take = 20,
) {
  if (!flag("MARKETPLACE")) return [];
  const args: unknown[] = [];
  const bind = (a: unknown) => "$" + args.push(a);
  const where = [eligible];
  const shops = mode === "shops";
  if (ids)
    where.push((shops ? "s.id" : "p.id") + "=ANY(" + bind(ids) + "::uuid[])");
  if (f.shop) where.push("s.slug=" + bind(f.shop));
  if (f.category) {
    const cat = bind(f.category);
    where.push("(p.category=" + cat + " OR c.parent_id=" + cat + ")");
  }
  if (f.region) where.push("l.id=" + bind(f.region));
  if (f.type) where.push("s.public_info->>'category'=" + bind(f.type));
  if (f.collection && z.uuid().safeParse(f.collection).success)
    where.push(
      "exists(select from shop_collections sc where sc.store_id=s.id and sc.visible and sc.id=any(p.collections) and sc.id=" +
        bind(f.collection) +
        ")",
    );
  if (f.omit && z.uuid().safeParse(f.omit).success)
    where.push("p.id<>" + bind(f.omit));
  if (f.method === "pickup" || f.method === "delivery")
    where.push(
      "exists(select from jsonb_array_elements(o.config->'delivery') d where d->>'enabled'='true' and d->>'pickup'=" +
        bind(String(f.method === "pickup")) +
        ")",
    );
  const q = normalize(String(f.q || "").slice(0, 80));
  const label = shops ? "s.display_name" : "p.data->>'name'";
  let rank = "";
  if (q) {
    for (const w of q.split(" ").slice(0, 10)) {
      const match = " LIKE " + bind("%" + w + "%");
      const shopText =
        "translate(lower(normalize(concat_ws(' ',s.display_name,s.public_info->>'category',l.name_en,l.name_my))),'၀၁၂၃၄၅၆၇၈၉','0123456789')";
      if (shops) {
        where.push(shopText + match);
        continue;
      }
      const price = /^\d{3,12}$/.test(w)
        ? " OR " + bind(w) + "::text=ANY(b.prices)"
        : "";
      where.push(`(market_text(p.data)${match}
       OR p.id IN (SELECT product FROM shop_variants WHERE active AND data->>'enabled'='true' AND market_text(data)${match})
       OR p.store_id IN (SELECT id FROM stores WHERE translate(lower(normalize(display_name)),'၀၁၂၃၄၅၆၇၈၉','0123456789')${match})
       OR p.category IN (SELECT id FROM categories WHERE lower(normalize(name_en||' '||name_my))${match})${price})`);
    }
    if (
      !(shops
        ? f.sort === "alpha"
        : ["new", "recent", "popular", "low", "high"].includes(f.sort || ""))
    ) {
      const term = bind(q);
      rank =
        "(lower(" +
        label +
        ")=" +
        term +
        ") DESC,(lower(" +
        label +
        ") LIKE " +
        term +
        "||'%') DESC,";
    }
  }
  const base = `from shop_products p join stores s on s.id=p.store_id join categories c on c.id=p.category
 left join locations l on l.id=s.public_info->>'region' left join order_settings o on o.store_id=s.id`;
  const page = Math.min(5000, Math.max(0, parseInt(f.page || "0") || 0));
  const limit = " LIMIT " + (take + 1) + " OFFSET " + page * take;
  const common = `s.slug,s.display_name seller,s.id store,l.name_en region,l.name_my region_my,s.public_info->>'category' kind`;
  if (shops)
    return query(
      `select ${common},s.description,s.logo IS NOT NULL has_logo,s.public_info->>'phone' phone,s.public_info->>'email' email,count(*)::int products ${base} where ${where.join(" AND ")} GROUP BY s.id,l.id ORDER BY ${f.sort === "alpha" ? "s.display_name" : rank + "s.catalogue_opt_in DESC"},s.id${limit}`,
      args,
    );
  if (f.offers === "yes")
    where.push("(p.data->>'original')::bigint>b.high AND b.live");
  if (f.stock === "yes") where.push("b.live");
  if (f.stock === "sold") where.push("NOT b.live");
  const range = [
    ["min", ">="],
    ["max", "<="],
  ].flatMap(([key, op]) =>
    f[key] && /^\d{1,12}$/.test(f[key]!)
      ? ["amount::bigint" + op + bind(f[key])]
      : [],
  );
  if (range.length)
    where.push(
      "exists(select from unnest(b.prices) amount where " +
        range.join(" AND ") +
        ")",
    );
  const order =
    f.sort === "low"
      ? "b.low"
      : f.sort === "high"
        ? "b.low DESC"
        : f.sort === "recent"
          ? "p.updated DESC"
          : f.sort === "popular"
            ? "saves DESC,p.published DESC"
            : (f.sort === "new" ? "" : rank) + "p.published DESC";
  // Ordinary browsing only needs balances for the visible page. When price or
  // stock determines membership we aggregate before pagination instead.
  const aggregate =
    f.sort === "low" ||
    f.sort === "high" ||
    f.stock === "yes" ||
    f.stock === "sold" ||
    f.offers === "yes" ||
    range.length > 0 ||
    q.split(" ").some((w) => /^\d{3,12}$/.test(w));
  const saves =
    "(select count(*) from market_marks mm where mm.kind='product' and mm.target=p.id and mm.principal like 'market:u:%')";
  const matches = where.join(" AND ");
  const options = `v.active and v.data->>'enabled'='true'`;
  const values = (balance: string) =>
    `v.id variant,coalesce(v.data->>'price',p.data->>'price')::bigint price,v.data->>'availability'<>'sold' and (v.data->>'tracked'='false' or ${balance}>0) ok`;
  const balances = `select ${values("v.available")} from shop_balance v where v.product=p.id and ${options}`;
  const summary = `select bool_or(ok) live,coalesce(min(price) filter(where ok),min(price)) low,coalesce(max(price) filter(where ok),max(price)) high,array_agg(price::text) filter(where ok) prices, array_agg(variant) filter(where ok) available_ids`;
  // With no open reservation, available equals stock. Resolve every possible
  // outstanding hold through the catalogue ledger in this same statement.
  const globalSort = aggregate && !f.shop && !ids;
  const stocks = globalSort
    ? `join (
  ${summary},product from (
   select v.product,${values("coalesce(h.available,v.stock)")}
   from shop_variants v join shop_products p on p.id=v.product
   left join (
     select active.variant,live.available from
       (select distinct variant from shop_movements where expires>statement_timestamp()) active
       join shop_balance live on live.id=active.variant
   ) h on h.variant=v.id
   where ${options} and p.status='published' and p.approved and (p.data->'channels'->>'market')::boolean
  ) opts group by product
  ) b on b.product=p.id`
    : `join lateral (${summary} from (${balances}) opts) b on b.low is not null`;
  const prefix = aggregate
    ? ""
    : `with page_ids as materialized (
    select p.id,${f.sort === "popular" ? saves : "0"} saves ${base}
    where ${matches} and exists(select from shop_variants v where v.product=p.id and ${options})
    order by ${order},p.id${limit}
  )`;
  const scope = aggregate ? "" : " join page_ids pg on pg.id=p.id ";
  return query(
    `${prefix} select ${common},p.id,p.category,p.data->>'name' name,p.data->'translations' translations,p.media[1] asset,p.data->>'original' original,b.live,b.low,b.high,case when cardinality(b.available_ids)=1 then b.available_ids[1] end variant,
 ${aggregate ? saves : "pg.saves"} saves,
 ARRAY(select distinct case when dm->>'pickup'='true' then 'pickup' else 'delivery' end from jsonb_array_elements(o.config->'delivery') dm where dm->>'enabled'='true') methods
 ${base} ${scope} ${stocks}
 ${aggregate ? "where " + matches : ""} ORDER BY ${order},p.id${aggregate ? limit : ""}`,
    args,
  );
}
