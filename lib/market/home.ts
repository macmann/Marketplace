import { query } from "../db";
export const sections = [
  "arrivals",
  "shops",
  "recent",
  "affordable",
  "popular",
  "updated",
  "offers",
  "featured",
  "featuredShops",
];
export async function homeSections() {
  const [r] = await query<{ sections: string[] }>(
    "select sections from market_home",
  );
  return r.sections;
}
import { eligibleStore } from "../commerce/stores";
export const categories = () =>
  query(`with visible as materialized(select distinct category from market_index b where store_id in(select s.id ${eligibleStore} and d.is_primary and s.marketplace_visible and s.catalogue_opt_in is not null) and (due is null or due>statement_timestamp()))
select c.id,c.name_en,c.name_my from categories c where c.enabled and (c.id in(select category from visible) or c.id in(select parent_id from categories where enabled and id in(select category from visible))) order by c.position`);
