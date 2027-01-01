import pg from "pg";
import { query } from "../db";
import { flag } from "../orders/model";
import { eligibleStore, resolve } from "../commerce/stores";
import { z } from "zod";
import { eligible } from "./search";
export const zone = () => process.env.MARKET_REPORT_ZONE || "Asia/Yangon";
export const tracking = () => flag("MARKETPLACE") && flag("MARKET_ANALYTICS");
export async function signal(kind: string, store?: string) {
  if (!tracking()) return;
  try {
    await query(
      "insert into market_tracking(day,store_id,kind,count) values((now() at time zone $1)::date,$2,$3,1) on conflict(day,store_id,kind) do update set count=market_tracking.count+1",
      [zone(), store || null, kind],
    );
  } catch {
    console.error("market_measurement_failed");
  }
}
const active = `select s.id ${eligibleStore} and d.is_primary`;
// Group live holds once for a platform scan. The indexed balance view remains
// cheaper for one store. Mirror shop_balance expiry and release semantics.
const catalog = (scoped = false) => {
  const balances = scoped
    ? "shop_balance"
    : `(select v.product,v.active,v.data,v.stock-coalesce(h.n,0) available from shop_variants v left join (
select m.variant,sum(m.quantity) n from shop_movements m where m.expires>statement_timestamp() and not exists(select from shop_movements x where x.reservation=m.id) group by m.variant
) h on h.variant=v.id)`;
  return `select p.store_id,count(*) products,min(p.published) first_publish,count(*) filter(where p.status='published' and p.approved) published,
 count(*) filter(where p.status='published' and p.approved and exists(select from ${balances} v where v.product=p.id and v.active and v.data->>'enabled'='true' and v.data->>'availability'<>'sold' and (v.data->>'tracked'='false' or v.available>0))) available,
 count(*) filter(where ${eligible}) eligible from shop_products p`;
};
export async function census() {
  if (!tracking()) return;
  await query(
    `insert into market_census(day,store_id,published,available,eligible,participating)
 select (now() at time zone $1)::date,s.id,coalesce(c.published,0),coalesce(c.available,0),coalesce(c.eligible,0),s.marketplace_visible and s.catalogue_opt_in is not null and s.id in(${active})
 from stores s left join (${catalog()} group by p.store_id)c on c.store_id=s.id
 on conflict(day,store_id) do update set published=excluded.published,available=excluded.available,eligible=excluded.eligible,participating=excluded.participating,observed=now()`,
    [zone()],
  );
}
export async function scope(actor: string, host: string, platform: boolean) {
  if (!flag("MARKETPLACE")) throw Error("denied");
  const s = platform ? null : await resolve(host);
  if (!platform && !s) throw Error("denied");
  const [u] = await query(
    `select id from users u where id=$1 and not suspended and deleted_at is null and
 (case when $2::uuid is null then role='ADMIN' else exists(select from store_memberships m where m.user_id=u.id and m.store_id=$2 and m.status='ACTIVE' and m.role in ('OWNER','MANAGER')) end)`,
    [actor, s?.id || null],
  );
  if (!u) throw Error("denied");
  return s;
}
// Isolate heavy reads from the transactional pool. Share only outstanding
// requests, after checking the caller, and never cache a completed snapshot.
const reads = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 2,
  allowExitOnIdle: true,
  application_name: "market-reports",
  connectionTimeoutMillis: 3000,
  statement_timeout: 9000,
});
reads.on("error", () => console.error("report_connection_closed"));
const pending = new Map<string, ReturnType<typeof snapshot>>();
export async function report(
  actor: string,
  host: string,
  platform: boolean,
  params: URLSearchParams,
) {
  const s = await scope(actor, host, platform);
  const range = params.get("range") || "30",
    tz = zone();
  const [dates] = await query(
    "select (now() at time zone $1)::date::text today",
    [tz],
  );
  const day = (offset: number) =>
    new Date(Date.parse(dates.today) - offset * 86400000)
      .toISOString()
      .slice(0, 10);
  const from =
    range === "custom"
      ? z.iso.date().parse(params.get("from"))
      : day(
          range === "yesterday"
            ? 1
            : range === "today"
              ? 0
              : ["7", "30", "90"].includes(range)
                ? Number(range) - 1
                : 29,
        );
  const to =
    range === "custom"
      ? z.iso.date().parse(params.get("to"))
      : day(range === "yesterday" ? 1 : 0);
  if (
    from > to ||
    to > dates.today ||
    Date.parse(to) - Date.parse(from) > 366 * 86400000
  )
    throw Error("dates");
  const key = JSON.stringify([s?.id, from, to, tz, range]);
  let work = pending.get(key);
  if (!work) {
    if (pending.size >= 4) throw Error("busy");
    work = snapshot(s, from, to, tz, range).finally(() => pending.delete(key));
    pending.set(key, work);
  }
  const result = await work;
  // Revoked access must also stop a waiting reader.
  if ((await scope(actor, host, platform))?.id !== s?.id) throw Error("denied");
  return result;
}
async function snapshot(
  s: Awaited<ReturnType<typeof scope>>,
  from: string,
  to: string,
  tz: string,
  range: string,
) {
  const client = await reads.connect();
  try {
    await client.query("begin isolation level repeatable read read only");
    await client.query("set local jit=off");
    await client.query("set local lock_timeout='1s'");
    await client.query("set local max_parallel_workers_per_gather=0");
    const args = [s?.id || null, from, to, tz];
    const period = `with period as(select $2::date::timestamp at time zone $4 lo,($3::date+1)::timestamp at time zone $4 hi,$1::uuid tenant)`;
    const sql = (q: string) => async () =>
      (await client.query<pg.QueryResultRow>(period + q, args)).rows;
    async function series(tasks: (() => Promise<pg.QueryResultRow[]>)[]) {
      const rows = [];
      for (const task of tasks) rows.push(await task());
      return rows;
    }
    const tenant = (key: string) =>
      s ? key + "=(select tenant from period)" : "true";
    const inRange = (key: string) =>
      key + ">=(select lo from period) and " + key + "<(select hi from period)";
    const orderBase = ` , sales as (select o.*, (snapshot->>'total')::bigint amount,regexp_replace(principal,'^market:','') buyer from shop_orders o where ${tenant("o.store_id")} and ${inRange("o.created")})`;
    const [
      channels,
      parents,
      traffic,
      shops,
      categories,
      trend,
      measure,
      activity,
      coverage,
    ] = await series([
      sql(
        orderBase +
          ` , counted as(select o.*,case when buyer like 'u:%' then not exists(select from shop_orders old where old.store_id=o.store_id and old.principal in(o.buyer,'market:'||o.buyer) and (old.created,old.id)<(o.created,o.id)) end first_seen from sales o)
 select case when source='social' then 'social/'||coalesce(snapshot->>'detail','Other') else source end as source,count(*) orders,sum(amount) gross,round(avg(amount)) average,
 coalesce(sum(amount)filter(where payment in ('paid','refunded','refundPending')),0) paid,
 coalesce(sum(amount)filter(where fulfilment in ('delivered','collected')),0) fulfilled,
 count(*)filter(where state='cancelled') cancelled,coalesce(sum(amount)filter(where state='cancelled'),0) cancelled_value,
 coalesce(sum(case when payment='refunded' then amount else coalesce((select sum(br.refund) from business_returns br where br.order_id=counted.id),0) end),0) refunded,count(*)filter(where state='completed') completed,
 count(*)filter(where buyer like 'g:%') guest,count(*)filter(where buyer like 'u:%') identified,count(*)filter(where first_seen) first_purchase,
 count(distinct store_id) merchants from counted group by 1 order by gross desc`,
      ),
      sql(
        orderBase +
          `, baskets as (select group_id,sum(amount) total,count(*) n from sales where source='market' and group_id is not null group by group_id)
 select count(*) parents,round(avg(total)) mean, count(*)filter(where ${s ? "true" : "n=(select jsonb_array_length(plan) from market_checkouts where id=baskets.group_id)"}) successful from baskets`,
      ),
      sql(
        ` select kind,sum(count) n from market_tracking where ${tenant("store_id")} and day between $2::date and $3::date group by kind order by kind`,
      ),
      sql(` , products as (${catalog(!!s)} where ${tenant("p.store_id")} group by p.store_id),
 orders as(select o.store_id,min(o.created) first_order,min(o.created)filter(where source='market') first_market,min(o.created)filter(where source in('web','app')) first_direct,
 min(o.created)filter(where state='completed') first_complete,
 count(*)filter(where ${inRange("o.created")}) orders,coalesce(sum((snapshot->>'total')::bigint)filter(where ${inRange("o.created")}),0) gross,
 count(*)filter(where state='pending' or payment in ('submitted','refundPending')) waiting
 from shop_orders o where ${tenant("o.store_id")} group by o.store_id),
 events as(select store_id,max(created) last_catalog from shop_events where ${tenant("store_id")} group by store_id),
 ops as(select o.store_id,max(a.created) last_order,min(a.created)filter(where a.action='complete') completed_at from order_activity a join shop_orders o on o.id=a.order_id where a.actor like 'm:%' and ${tenant("o.store_id")} group by o.store_id),
 milestones as(select store_id,bool_or(available>0) stocked,bool_or(published>=5) five,bool_or(participating) joined from market_census where ${tenant("store_id")} group by store_id)
 select st.display_name name,st.slug,st.status,st.created_at, to_char(st.created_at at time zone $4,'YYYY-MM') cohort,
 st.id in (${active}) enabled,st.catalogue_web and st.id in (${active}) storefront,st.marketplace_visible and st.catalogue_opt_in is not null and st.id in (${active}) participating,
 ${inRange("st.created_at")} onboarded,${inRange("o.first_order")} new_buyer,${inRange("o.first_market")} new_market,
 p.first_publish,p.products,p.published,p.available,p.eligible,o.first_direct,o.first_market,coalesce(x.completed_at,o.first_complete) first_complete,o.waiting,o.gross,o.orders,m.stocked,m.joined,m.five,
 e.last_catalog>now()-interval '30 days' updated, greatest(e.last_catalog,x.last_order)>now()-interval '7 days' active7,greatest(e.last_catalog,x.last_order)>now()-interval '30 days' active30
 from stores st left join products p on p.store_id=st.id left join orders o on o.store_id=st.id left join events e on e.store_id=st.id left join ops x on x.store_id=st.id left join milestones m on m.store_id=st.id where ${tenant("st.id")} order by o.gross desc nulls last,st.slug`),
      sql(
        ` select c.name_en,c.name_my,count(*) n from shop_products p join categories c on c.id=p.category where ${tenant("p.store_id")} and ${eligible} group by c.id order by n desc limit 10`,
      ),
      sql(
        orderBase +
          ` , dates as(select generate_series($2::date,$3::date,'1 day'::interval)::date AS day),
 purchases as(select (created at time zone $4)::date AS day,count(*) n from sales group by 1),
 onboarding as(select (created_at at time zone $4)::date AS day,count(*) n from stores where ${tenant("id")} and ${inRange("created_at")} group by 1),
 supply as(select day,sum(available) available,sum(published) published from market_census where ${tenant("store_id")} and day between $2::date and $3::date group by day)
 select d.day::text AS day,coalesce(p.n,0) orders,coalesce(a.n,0) merchants,supply.available,supply.published from dates d left join purchases p using(day) left join onboarding a using(day) left join supply using(day) order by d.day`,
      ),
      sql(
        ` select count(*)filter(where ${inRange("created")}) additions,count(*)filter(where ${inRange("published")}) published from shop_products where ${tenant("store_id")}`,
      ),
      sql(` select (select count(distinct product) from market_changes where ${tenant("store_id")} and event='withdraw' and ${inRange("created")}) withdrawn,
 (select count(distinct variant) from shop_movements where ${tenant("store_id")} and ${inRange("created")}) changed`),
      sql(
        ` select (select min(started) from market_tracking where ${tenant("store_id")}) since,(select created from market_observation_start) installed`,
      ),
    ]);
    await client.query("commit");
    return {
      range,
      from,
      to,
      tz,
      store: s?.display_name,
      channels,
      traffic,
      shops,
      categories,
      trend,
      parents: parents[0].parents,
      mean: parents[0].mean,
      successful: parents[0].successful,
      additions: measure[0].additions,
      published: measure[0].published,
      withdrawn: activity[0].withdrawn,
      changed: activity[0].changed,
      since: coverage[0].since,
      installed: coverage[0].installed,
    };
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
