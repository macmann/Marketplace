import { z } from "zod";
import {
  authorizeStore,
  transaction,
  eligibleStore,
  type Store,
} from "../commerce/stores";
import { requireValue as check } from "../catalogue/model";
import { hash } from "../orders/service";
import { zone } from "../market/analytics";
import { command, enabled, rights, write } from "./model";
import {
  prepareSale,
  sell,
  reverse,
  normalized,
  methods,
  type Context,
} from "./sales";
import { cashBook, dates, report } from "./reports";
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, canonical(v)]),
    );
  return value;
}
export async function business(
  store: Store,
  user: string,
  key: string,
  input: unknown,
  estimate = false,
) {
  check(enabled(), "disabled");
  z.uuid().parse(key);
  const c = command.parse(input),
    a = c.action,
    s = store.id;
  const writing =
    write.has(a) || (c.action === "draft" && c.body !== undefined);
  return transaction(user, async (db, audit) => {
    const { current, m } = await authorizeStore(db, store, user, writing);
    const rows: Context["rows"] = async (sql, args = []) =>
      (await db.query(sql, args)).rows;
    const [grant] = await rows(
      "select preset from business_access where store_id=$1 and member=$2",
      [s, m.id],
    );
    const role =
      m.role === "STAFF" && grant?.preset === "cashier"
        ? "cashier"
        : m.role === "VIEWER" && grant?.preset === "report"
          ? "report"
          : m.role;
    const capabilities = rights[role] || [];
    const can = (name: string) => capabilities.includes(name);
    const ctx = { db, s: current, user, key, rows, can };
    const digest = hash(JSON.stringify(canonical(c)));
    if (estimate) {
      check(
        (c.action === "sale" || c.action === "order") && can(c.action),
        "denied",
      );
      const { total, change, snapshot } = await prepareSale(ctx, c);
      return {
        total,
        change,
        discount: snapshot.adjustments,
        fee: snapshot.fee,
      };
    }
    if (a === "context") {
      const [date] = await rows(
        "select (now() at time zone $1)::date::text today",
        [zone()],
      );
      const stores = await rows(
        `select s.display_name,s.slug,d.hostname ${eligibleStore} and d.is_primary and exists(select from store_memberships m where m.user_id=$1 and m.store_id=s.id and m.status='ACTIVE') order by s.display_name`,
        [user],
      );
      const config = can("sale")
        ? await rows(
            "select p->>'name' name,p->>'id' id from order_settings,jsonb_array_elements(config->'payments') p where store_id=$1 and p->>'enabled'='true' and p->>'type' not in ('cod','pickup')",
            [s],
          )
        : [];
      const categories = can("search")
        ? await rows(
            "select id,name_en,name_my from categories where enabled order by position",
          )
        : [];
      return {
        store: s,
        seller: current.display_name,
        logo: (
          await rows(
            "select brand_revision from stores where id=$1 and logo is not null",
            [s],
          )
        )[0]?.brand_revision,
        role,
        capabilities,
        stores,
        categories,
        today: date.today,
        zone: zone(),
        scope: hash(s + user),
        methods: [
          ...methods.map((id) => ({ id, name: id })),
          ...config.map((p) => ({ id: "custom:" + p.id, name: p.name })),
        ],
      };
    }
    if (c.action === "recover" || (writing && a !== "draft")) {
      const [old] = await rows(
        "select actor,digest,result from business_commands where store_id=$1 and operation=$2",
        [s, c.action === "recover" ? c.operation : key],
      );
      if (old) {
        check(old.actor === user && can(old.result.action), "denied");
        check(a === "recover" || old.digest === digest, "conflict");
        return old.result.data;
      }
      check(a !== "recover", "missing");
    }
    check(can(a), "denied");
    const page = "page" in c ? c.page * 20 : 0;
    const q = "q" in c ? "%" + c.q.replace(/[!%_]/g, (x) => "!" + x) + "%" : "";
    if (c.action === "search") {
      const order =
        c.sort === "name"
          ? ""
          : c.sort === "recent"
            ? "sales.last desc nulls last,"
            : "sales.units desc nulls last,";
      return rows(
        `select p.id product,p.revision,p.data->>'name' name,p.media[1] asset,v.id variant,v.data->>'label' label,
 coalesce(v.data->>'price',p.data->>'price')::bigint price,v.data->>'sku' sku,v.data->>'tracked'='true' tracked,v.available,
 v.data->>'availability'<>'sold' and (v.data->>'tracked'='false' or v.available>0) live
 ${can("cost") ? ",p.data->>'cost' product_cost,bc.cost,coalesce(bc.revision,0) cost_revision" : ""}
 from shop_products p join shop_balance v on v.store_id=p.store_id and v.product=p.id left join business_costs bc on bc.store_id=p.store_id and bc.target=v.id
 ${order ? `left join (select i->>'variant' variant,sum((i->>'quantity')::int) units,max(created) last from shop_orders o,jsonb_array_elements(snapshot->'items') i where store_id=$1 and state='completed' group by 1) sales on sales.variant=v.id::text` : ""}
 where p.store_id=$1 and p.status='published' and p.approved and v.active and v.data->>'enabled'='true' and ($2='' or p.category=$2) and concat_ws(' ',p.data->>'name',p.data->>'sku',v.data->>'sku',v.data->>'label',p.data->'translations') ilike $3 escape '!'
 order by ${order} p.data->>'name',p.id,v.position,v.id limit 21 offset $4`,
        [s, c.category || "", q, page],
      );
    }
    if (c.action === "transactions")
      return rows(
        `select o.id,o.ref,o.state,o.source,b.detail,o.snapshot->>'total' total from shop_orders o left join business_sales b on o.id=b.order_id where o.store_id=$1 and ($2 or b.actor=$3) and o.ref ilike $4 escape '!' order by o.created desc,o.id limit 21 offset $5`,
        [s, can("return"), user, q, page],
      );
    if (c.action === "receipt") {
      const [o] = await rows(
        `select o.id,ref,created,state,payment,fulfilment,revision,source,snapshot,b.tender,b.change_due,b.exchange from shop_orders o left join business_sales b on o.id=b.order_id where o.store_id=$1 and o.id=$2 and ($3 or b.actor=$4)`,
        [s, c.id, can("return"), user],
      );
      check(o, "missing");
      const p = o.snapshot;
      const [totals] = await rows(
        "select coalesce(sum(amount)filter(where amount>0),0) collected,coalesce(-sum(amount)filter(where amount<0),0) refunded from business_payments where order_id=$1",
        [o.id],
      );
      const returned = await rows(
        "select line,sum(quantity) quantity,sum(refund) refund from business_returns where order_id=$1 group by line",
        [o.id],
      );
      return {
        ...o,
        ...totals,
        returned,
        snapshot: {
          seller: p.seller,
          items: p.items,
          fee: p.fee,
          total: p.total,
          discount: p.adjustments,
          message: p.customer.notes,
          method: p.payment.name,
          detail: p.detail,
        },
      };
    }
    if (c.action === "contacts")
      return rows(
        "select id,name,phone,town,address,revision from business_contacts where store_id=$1 and not archived and (name ilike $2 escape '!' or ($3<>'' and phone like '%'||$3||'%')) order by name,id limit 21 offset $4",
        [
          s,
          q,
          c.q
            .replace(/[၀-၉]/g, (d) => String(d.charCodeAt(0) - 4160))
            .replace(/\D/g, "")
            .replace(/^95/, "0"),
          page,
        ],
      );
    if (c.action === "customer") {
      const [person] = await rows(
        "select * from business_contacts where store_id=$1 and id=$2 and not archived",
        [s, c.id],
      );
      check(person, "missing");
      const [stats] = await rows(
        "select max(o.created) last,count(*)filter(where o.state='completed') purchases,count(*)filter(where o.state in ('pending','confirmed')) outstanding from shop_orders o join business_sales b on o.id=b.order_id where b.store_id=$1 and b.contact=$2",
        [s, c.id],
      );
      return {
        ...person,
        ...stats,
        orders: await rows(
          "select o.id,ref,state,created,source,b.detail,b.actor=$4 owned,snapshot->>'total' total from shop_orders o join business_sales b on o.id=b.order_id where b.store_id=$1 and b.contact=$2 order by created desc limit 21 offset $3",
          [s, c.id, page, user],
        ),
      };
    }
    if (c.action === "staff")
      return rows(
        "select m.id,u.name,m.role,m.status,coalesce(b.preset,'none') preset,coalesce(b.revision,0) revision from store_memberships m join users u on u.id=m.user_id left join business_access b on b.member=m.id and b.store_id=m.store_id where m.store_id=$1 order by u.name",
        [s],
      );
    if (c.action === "draft") {
      if (c.body !== undefined) {
        if (c.body)
          await rows(
            "insert into business_drafts values($1,$2,$3,$4,now()) on conflict(store_id,actor,mode) do update set body=excluded.body,updated=now()",
            [s, user, c.mode, JSON.stringify({ role, data: c.body })],
          );
        else
          await rows(
            "delete from business_drafts where store_id=$1 and actor=$2 and mode=$3",
            [s, user, c.mode],
          );
        return { ok: true };
      }
      const [r] = await rows(
        "select body from business_drafts where store_id=$1 and actor=$2 and mode=$3 and updated>now()-interval '24 hours'",
        [s, user, c.mode],
      );
      return { body: r?.body?.role === role ? r.body.data : "" };
    }
    if (c.action === "report") {
      if (c.export) {
        check(can("export"), "denied");
        await audit(s, "business.export", key, { from: c.from, to: c.to });
      }
      const summary = await report(ctx, c.from, c.to);
      if (!c.export || !can("expenses")) return summary;
      const expenseEntries = await rows(
        "select e.day::text as day,e.category,e.description,e.amount,e.method,e.void,u.name as operator from business_expenses e join users u on u.id=e.actor where e.store_id=$1 and e.day between $2 and $3 order by e.day,e.id",
        [s, c.from, c.to],
      );
      return { ...summary, expenseEntries };
    }
    if (c.action === "cash") return cashBook(ctx, c.day);
    if (c.action === "expenses") {
      dates(c.from, c.to);
      return rows(
        "select *,day::text as day from business_expenses where store_id=$1 and day between $2 and $3 order by business_expenses.day desc,id limit 21 offset $4",
        [s, c.from, c.to, page],
      );
    }
    if (c.action === "history")
      return rows(
        `select h.kind,h.previous,h.current_value,h.created,h.reason,h.actor,b.notes,
 case when b.order_id is not null then (select jsonb_agg(jsonb_build_object('line',line,'note',private_note,'photo',photo)) from business_lines where order_id=b.order_id and (private_note is not null or photo is not null)) end as annotations,
 r.quantity,r.restock,r.refund,r.line
 from business_history h left join business_sales b on h.store_id=b.store_id and h.target=b.order_id and h.kind in ('sale','order')
 left join business_returns r on h.store_id=r.store_id and h.operation=r.operation
 where h.store_id=$1 and h.target=$2 order by h.created desc limit 50`,
        [s, c.id],
      );
    let before: unknown = null;
    const perform = async () => {
      switch (c.action) {
        case "sale":
        case "order":
          return sell(ctx, c);
        case "return":
          return reverse(ctx, c);
        case "access": {
          const [member] = await rows(
            "select m.role,b.preset,coalesce(b.revision,0) revision from store_memberships m left join business_access b on b.member=m.id where m.id=$1 and m.store_id=$2 and m.status='ACTIVE'",
            [c.id, s],
          );
          check(member && member.revision === c.revision, "conflict");
          check(
            c.preset === "none" ||
              member.role === (c.preset === "cashier" ? "STAFF" : "VIEWER"),
            "denied",
          );
          before = member;
          await rows(
            "insert into business_access values($1,$2,$3,1) on conflict(store_id,member) do update set preset=$3,revision=business_access.revision+1",
            [s, c.id, c.preset],
          );
          return { id: c.id, revision: c.revision + 1 };
        }
        case "cost": {
          const [p] = await rows(
            "select data->>'cost' cost,revision from shop_products where id=$1 and store_id=$2",
            [c.id, s],
          );
          if (p) {
            check(p.revision === c.revision, "conflict");
            before = p;
            await rows(
              "update shop_products set data=jsonb_set(data,'{cost}',coalesce(to_jsonb($1::bigint),'null'::jsonb)),revision=revision+1 where id=$2 and store_id=$3",
              [c.cost, c.id, s],
            );
          } else {
            const [v] = await rows(
              "select bc.cost,coalesce(bc.revision,0) revision from shop_variants v left join business_costs bc on bc.target=v.id and bc.store_id=v.store_id where v.id=$1 and v.store_id=$2",
              [c.id, s],
            );
            check(v && v.revision === c.revision, "conflict");
            before = v;
            await rows(
              "insert into business_costs values($1,$2,$3,1) on conflict(store_id,target) do update set cost=$3,revision=business_costs.revision+1",
              [s, c.id, c.cost],
            );
          }
          return { id: c.id, revision: c.revision + 1 };
        }
        case "contact": {
          const args = [
            s,
            c.name,
            normalized(c.phone),
            c.address,
            c.town,
            c.notes,
            c.archived,
          ];
          if (c.id)
            before = (
              await rows(
                "select * from business_contacts where store_id=$1 and id=$2",
                [s, c.id],
              )
            )[0];
          const [r] = c.id
            ? await rows(
                "update business_contacts set name=$2,phone=$3,address=$4,town=$5,notes=$6,archived=$7,revision=revision+1 where store_id=$1 and id=$8 and revision=$9 returning id,revision",
                [...args, c.id, c.revision],
              )
            : await rows(
                "insert into business_contacts(store_id,name,phone,address,town,notes,archived) values($1,$2,$3,$4,$5,$6,$7) returning id,revision",
                args,
              );
          check(r, "conflict");
          return r;
        }
        case "expense": {
          if (c.id) {
            check(c.reason, "reason");
            before = (
              await rows(
                "select * from business_expenses where store_id=$1 and id=$2",
                [s, c.id],
              )
            )[0];
          }
          const args = [
            s,
            c.day,
            c.category,
            c.description,
            c.amount,
            c.method,
            c.photo,
            user,
            c.void,
          ];
          const [r] = c.id
            ? await rows(
                "update business_expenses set day=$2,category=$3,description=$4,amount=$5,method=$6,photo=$7,actor=$8,void=$9,revision=revision+1 where store_id=$1 and id=$10 and revision=$11 and not void returning id,revision",
                [...args, c.id, c.revision],
              )
            : await rows(
                "insert into business_expenses(store_id,day,category,description,amount,method,photo,actor,void) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id,revision",
                args,
              );
          check(r, "conflict");
          return r;
        }
        case "move":
          return (
            await rows(
              "insert into business_cash(store_id,day,actor,amount,reason) values($1,$2,$3,$4,$5) returning id",
              [s, c.day, user, c.withdraw ? -c.amount : c.amount, c.reason],
            )
          )[0];
        case "close": {
          const { history, moves, ...book } = await cashBook(ctx, c.day);
          before = history[0];
          check(
            (history[0]?.revision || 0) === c.revision &&
              book.net + c.opening === c.expected,
            "conflict",
          );
          check(!c.revision || c.notes, "reason");
          const figures = {
            ...book,
            opening: c.opening,
            counted: c.counted,
            expected: c.expected,
            difference: c.counted - c.expected,
          };
          await rows(
            "insert into business_close(store_id,day,revision,actor,figures,notes) values($1,$2,$3,$4,$5,$6)",
            [s, c.day, c.revision + 1, user, figures, c.notes],
          );
          return { id: key, revision: c.revision + 1, ...figures };
        }
        default:
          throw Error("invalid");
      }
    };
    const result = await perform();
    const reason = "reason" in c ? c.reason : "";
    await rows(
      "insert into business_history(store_id,operation,actor,kind,target,reason,previous,current_value) values($1,$2,$3,$4,$5,$6,$7,$8)",
      [
        s,
        key,
        user,
        a,
        result.id,
        reason,
        before,
        ["sale", "order", "return"].includes(a) ? result : c,
      ],
    );
    await rows(
      "insert into business_commands(store_id,operation,actor,digest,result) values($1,$2,$3,$4,$5)",
      [s, key, user, digest, { action: a, data: result }],
    );
    await audit(s, "business." + a, result.id, { operation: key });
    return result;
  });
}
