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
