import { eligibleStore } from "../commerce/stores";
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
): Promise<import("pg").QueryResultRow[]> {
  if (!flag("MARKETPLACE")) return [];
  const args: unknown[] = [];
  const bind = (a: unknown) => "$" + args.push(a);
  await query(
    "select market_refresh(id) from market_index where due<=statement_timestamp() order by id limit 200",
  );
  const where = [
    `b.store_id in(select s.id ${eligibleStore} and d.is_primary and s.marketplace_visible and s.catalogue_opt_in is not null)`,
    "b.category in(select id from categories where enabled)",
    "(b.due is null or b.due>statement_timestamp())",
  ];
  if (f.featured === "yes")
    where.push(mode === "shops" ? "s.market_feature" : "b.featured");
  const shops = mode === "shops";
  if (ids)
    where.push((shops ? "s.id" : "b.id") + "=ANY(" + bind(ids) + "::uuid[])");
  if (f.shop)
    where.push(
      "b.store_id=(select id from stores where slug=" + bind(f.shop) + ")",
    );
  if (f.category) {
    const cat = bind(f.category);
    where.push(
      "(b.category=" +
        cat +
        " OR b.category in (select id from categories where parent_id=" +
        cat +
        "))",
    );
  }
  if (f.region) where.push("l.id=" + bind(f.region));
  if (f.type) where.push("s.public_info->>'category'=" + bind(f.type));
  if (f.collection && z.uuid().safeParse(f.collection).success)
    where.push(
      "exists(select from shop_collections sc where sc.store_id=b.store_id and sc.visible and exists(select from shop_products p where p.id=b.id and sc.id=any(p.collections)) and sc.id=" +
        bind(f.collection) +
        ")",
    );
  if (f.omit && z.uuid().safeParse(f.omit).success)
    where.push("b.id<>" + bind(f.omit));
  if (f.method === "pickup" || f.method === "delivery")
    where.push(
      "exists(select from jsonb_array_elements(o.config->'delivery') d where d->>'enabled'='true' and d->>'pickup'=" +
        bind(String(f.method === "pickup")) +
        ")",
    );
  const q = normalize(String(f.q || "").slice(0, 80));
  const label = shops ? "s.display_name" : "b.name";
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
        ? " OR " + bind(w) + "::bigint=ANY(b.prices)"
        : "";
      const fuzzy =
        f.fuzzy === "yes" && w.length >= 4
          ? " OR lower(b.name) % " + bind(w)
          : "";
      where.push(`(b.words${match}
       OR b.store_id IN (SELECT id FROM stores WHERE translate(lower(normalize(display_name)),'၀၁၂၃၄၅၆၇၈၉','0123456789')${match})
       OR b.category IN (SELECT id FROM categories WHERE lower(normalize(name_en||' '||name_my))${match})${price}${fuzzy})`);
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
  const base = `from market_index b join stores s on s.id=b.store_id
 left join locations l on l.id=s.public_info->>'region' left join order_settings o on o.store_id=s.id`;
  const page = Math.min(5000, Math.max(0, parseInt(f.page || "0") || 0));
  const limit = " LIMIT " + (take + 1) + " OFFSET " + page * take;
  const common = `s.slug,s.display_name seller,s.id store,l.name_en region,l.name_my region_my,s.public_info->>'category' kind`;
  if (shops)
    return query(
      `select ${common},s.description,s.logo IS NOT NULL has_logo,s.public_info->>'phone' phone,s.public_info->>'email' email,count(*)::int products ${base} where ${where.join(" AND ")} GROUP BY s.id,l.id ORDER BY ${f.sort === "alpha" ? "s.display_name" : rank + "s.market_feature DESC,s.catalogue_opt_in DESC"},s.id${limit}`,
      args,
    );
  if (f.offers === "yes")
    where.push(
      "exists(select from shop_products p where p.id=b.id and (p.data->>'original')::bigint>b.high) AND b.live",
    );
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
          ? "b.updated DESC"
          : f.sort === "popular"
            ? "saves DESC,b.published DESC"
            : (f.sort === "new" ? "" : rank) + "b.published DESC";
  const saves =
    f.sort === "popular"
      ? "(select count(*) from market_marks mm where mm.kind='product' and mm.target=b.id and mm.principal like 'market:u:%')"
      : "0";
  const rows = await query(
    `with hits as materialized (
    select b.id,${saves} saves ${f.region || f.method || f.type ? base : "from market_index b"}
    where ${where.join(" AND ")} order by ${order},b.id${limit})
    select ${common},p.id,p.category,p.data->>'name' name,p.data->'translations' translations,p.media[1] asset,p.data->>'original' original,b.live,b.low,b.high,case when cardinality(b.available_ids)=1 then b.available_ids[1] end variant,hits.saves,
    ARRAY(select distinct case when dm->>'pickup'='true' then 'pickup' else 'delivery' end from jsonb_array_elements(o.config->'delivery') dm where dm->>'enabled'='true') methods
    ${base} join hits on hits.id=b.id join shop_products p on p.id=b.id and p.store_id=b.store_id
    where ${eligible} order by ${order},b.id`,
    args,
  );
  if (
    !rows.length &&
    q.length >= 4 &&
    !page &&
    !f.fuzzy &&
    !ids &&
    !f.shop &&
    !/^\d+$/.test(q)
  ) {
    return (await search({ ...f, fuzzy: "yes" }, mode, ids, take)).map((r) => ({
      ...r,
      suggested: true,
    }));
  }
  return rows;
}
