import { zone } from "../market/analytics";
import { requireValue as check } from "../catalogue/model";
import type { Context } from "./sales";
const range = (col: string) =>
  col +
  ">=($2::date::timestamp at time zone $4) and " +
  col +
  "<(($3::date+1)::timestamp at time zone $4)";
export async function cashBook({ rows, s }: Context, day: string) {
  const [money] = await rows(
    `select coalesce(sum(amount)filter(where amount>0 and source='pos'),0) sales,coalesce(sum(amount)filter(where amount>0 and source<>'pos'),0) collections,coalesce(-sum(amount)filter(where amount<0),0) refunds from business_payments p join shop_orders o on o.id=p.order_id where p.store_id=$1 and p.method='cash' and ${range("p.created")}`,
    [s.id, day, day, zone()],
  );
  const [cost] = await rows(
    "select coalesce(sum(amount),0) expenses from business_expenses where store_id=$1 and day=$2 and not void and method='cash'",
    [s.id, day],
  );
  const moves = await rows(
    "select amount,reason,created from business_cash where store_id=$1 and day=$2 order by created desc",
    [s.id, day],
  );
  const history = await rows(
    "select c.*,u.name from business_close c join users u on u.id=c.actor where c.store_id=$1 and day=$2 order by revision desc",
    [s.id, day],
  );
  const sales = +money.sales,
    collections = +money.collections,
    refunds = +money.refunds,
    expenses = +cost.expenses,
    additions = moves.reduce((a, m) => a + Math.max(0, +m.amount), 0),
    withdrawals = moves.reduce((a, m) => a + Math.max(0, -m.amount), 0);
  return {
    sales,
    collections,
    refunds,
    expenses,
    additions,
    withdrawals,
    net: sales + collections - refunds - expenses + additions - withdrawals,
    moves,
    history,
  };
}
export function dates(from: string, to: string) {
  check(
    to >= from && Date.parse(to) - Date.parse(from) <= 366 * 86400000,
    "dates",
  );
}
export async function report(ctx: Context, from: string, to: string) {
  dates(from, to);
  const { rows, s, can } = ctx;
  const run = (sql: string) => rows(sql, [s.id, from, to, zone()]);
  const [summary] =
    await run(`select count(*)filter(where ${range("created")}) placed,
 count(*)filter(where state='pending') pending,count(*)filter(where payment='submitted') review,
 count(*)filter(where state='confirmed' and fulfilment='preparing' and snapshot#>>'{delivery,pickup}'='false') dispatch,
 coalesce(sum((snapshot->>'total')::bigint)filter(where state in('pending','confirmed') and payment not in ('paid','refunded')),0) outstanding,
 coalesce(sum((snapshot->>'total')::bigint)filter(where state in('pending','confirmed') and payment='unpaid' and snapshot#>>'{payment,type}'='cod'),0) cod
 from shop_orders where store_id=$1`);
  const payments = await run(
    `select method,coalesce(sum(amount)filter(where amount>0),0) collected,coalesce(-sum(amount)filter(where amount<0),0) refunded from business_payments where store_id=$1 and ${range("created")} group by method order by method`,
  );
  const expenses = await rows(
    "select category,sum(amount) amount from business_expenses where store_id=$1 and not void and day between $2 and $3 group by category order by amount desc",
    [s.id, from, to],
  );
  const movements = await run(
    `select kind,sum(quantity) units from shop_movements where store_id=$1 and ${range("created")} group by kind`,
  );
  const [stock] = await rows(
    `select count(*)filter(where available<=0 or v.data->>'availability'='sold') sold,count(*)filter(where available between 1 and coalesce((v.data->>'low')::int,3)) low from shop_balance v join shop_products p on p.id=v.product where v.store_id=$1 and active and p.status='published' and v.data->>'tracked'='true' and v.data->>'enabled'='true'`,
    [s.id],
  );
  const recent = await run(
    `select id,ref,created,state,source,snapshot->>'detail' detail,snapshot->>'total' total from shop_orders where store_id=$1 and ${range("created")} order by created desc limit 12`,
  );
  const channels = await run(
    `select source,coalesce(snapshot->>'detail',source) channel,count(*) orders,sum((snapshot->>'total')::bigint) gross,count(*) filter(where state='completed') completed from shop_orders where store_id=$1 and ${range("created")} group by 1,2 order by gross desc`,
  );
  const [financial] = await run(
    `select count(*) completed,coalesce(sum((snapshot->>'total')::bigint),0) sales,coalesce(sum((snapshot->>'fee')::bigint),0) delivery,coalesce(sum((snapshot->>'adjustments')::bigint),0) discounts from shop_orders where store_id=$1 and state='completed' and ${range("created")}`,
  );
  const staff = await run(
    `select coalesce(u.name,'Online') operator,count(*) orders,sum((o.snapshot->>'total')::bigint) gross from shop_orders o left join business_sales b on b.order_id=o.id left join users u on u.id=b.actor where o.store_id=$1 and ${range("o.created")} group by u.id order by gross desc`,
  );
  const products =
    await run(`with sales as (select o.id,x.n-1 line,x.i->>'name' name,x.i->>'product' product,x.i->>'label' label,(x.i->>'quantity')::int qty,(x.i->>'total')::bigint value
from shop_orders o cross join lateral jsonb_array_elements(o.snapshot->'items') with ordinality x(i,n)
where o.store_id=$1 and o.state='completed' and ${range("o.created")}),
ret as(select order_id,line,sum(quantity) qty,sum(refund) refunded from business_returns where store_id=$1 group by order_id,line)
select a.name,a.label,a.product,coalesce(l.category,'—') category,sum(a.qty-coalesce(r.qty,0)) units,sum(value-coalesce(r.refunded,0)) net,
sum(a.qty) sold,sum(a.qty)filter(where cost is not null) known,sum(value-coalesce(r.refunded,0))filter(where cost is not null) covered,sum((a.qty-coalesce(r.qty,0))*cost) costs
from sales a left join business_lines l on l.order_id=a.id and l.line=a.line left join ret r on r.order_id=a.id and r.line=a.line group by 1,2,3,4 order by units desc,net desc`);
  const sum = (list: typeof products, k: string) =>
    list.reduce((a, r) => a + Number(r[k] || 0), 0);
  const known = sum(products, "known"),
    sold = sum(products, "sold"),
    profit = known ? sum(products, "covered") - sum(products, "costs") : null;
  const totals = {
    ...summary,
    ...stock,
    ...financial,
    net: sum(products, "net"),
    collected: sum(payments, "collected"),
    refunded: sum(payments, "refunded"),
    expenses: sum(expenses, "amount"),
  };
  const categories = new Map<string, number>();
  for (const p of products)
    categories.set(
      p.category,
      (categories.get(p.category) || 0) + Number(p.net),
    );
  return {
    from,
    to,
    zone: zone(),
    totals,
    channels,
    staff,
    payments,
    expenses,
    movements,
    recent,
    categories: [...categories].map(([category, net]) => ({ category, net })),
    products: products
      .slice(0, 100)
      .map(({ name, label, units, net }) => ({ name, label, units, net })),
    ...(can("cost")
      ? {
          estimate: {
            known,
            sold,
            profit,
            costs: known ? sum(products, "costs") : null,
            operating:
              profit !== null && known === sold
                ? profit - totals.expenses
                : null,
          },
        }
      : {}),
  };
}
