import { eligibleStore } from "../commerce/stores";
import { signal } from "./analytics";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { pool, query } from "../db";
import { liveStore } from "../mobile/configuration";
import { requireValue as check } from "../catalogue/model";
import {
  command,
  customer,
  flag,
  groupBaskets,
  type Config,
} from "../orders/model";
import { run, hash } from "../orders/service";
import { eligible } from "./search";

export type Buyer = { user?: string; guest: string };
export const owner = (b: Buyer) =>
  "market:" + (b.user ? "u:" + b.user : "g:" + b.guest);
const id = z.uuid();
const choice = z.strictObject({
  store: id,
  delivery: z.string().trim().min(1).max(500),
  payment: z.string().trim().min(1).max(500),
  quote: z.string().optional(),
});
const request = z.object({
  customer,
  groups: z.array(choice).min(1).max(20),
  buy: z
    .strictObject({
      product: id,
      variant: id,
      quantity: z.int().min(1).max(99),
    })
    .optional(),
});
type Part = {
  store: string;
  key: string;
  seller: string;
  input: Extract<z.infer<typeof command>, { action: "submit" }>;
};
const cleanError = (e: unknown) =>
  e instanceof Error &&
  [
    "login",
    "unavailable",
    "method",
    "location",
    "changed",
    "conflict",
    "revoked",
    "disabled",
    "denied",
    "missing",
    "transition",
    "expired",
    "STORE_UNAVAILABLE",
  ].includes(e.message)
    ? e.message
    : "invalid";
export { cleanError };
export function labels(config: Config) {
  return {
    terms: config.terms,
    guest: config.guest,
    delivery: config.delivery.filter((d) => d.enabled),
    payments: config.payments
      .filter((p) => p.enabled && (!p.evidence || flag("PAYMENT_EVIDENCE")))
      .map(({ name, id, type, methods }) => ({ name, id, type, methods })),
  };
}
async function context(b: Buyer, store: string, group?: string) {
  return {
    ...b,
    channel: "market" as const,
    store: await liveStore(pool, id.parse(store)),
    merchant: false,
    group,
  };
}
async function productStore(product: string, variant: string) {
  const [p] = await query(
    `select p.store_id from shop_products p join shop_balance v on v.product=p.id where p.id=$1 and v.id=$2 and v.active and v.data->>'enabled'='true' and ${eligible}`,
    [id.parse(product), id.parse(variant)],
  );
  check(p, "unavailable");
  return p.store_id as string;
}
async function carts(b: Buyer, buy?: z.infer<typeof request>["buy"]) {
  const stores = buy
    ? [await productStore(buy.product, buy.variant)]
    : (
        await query(
          "select distinct store_id from shop_baskets where principal=any($1::text[]) and items <> '[]' order by store_id",
          [[owner(b), owner({ guest: b.guest })]],
        )
      ).map((r) => r.store_id);
  const groups = [];
  for (const store of stores) {
    const [visible] = await query(
      "select 1 from shop_products p where p.store_id=$1 and " +
        eligible +
        " limit 1",
      [store],
    );
    if (!visible) {
      groups.push({ store, unavailable: true });
      continue;
    }
    const ctx = await context(b, store);
    const cart = await run(ctx, randomUUID(), { action: "cart" });
    if (buy) {
      const [row] = await query(
        `select p.data->>'name' name,v.data->>'label' label,v.data->>'availability'<>'sold' and (v.data->>'tracked'='false' or v.available>=$3) available,coalesce(v.data->>'price',p.data->>'price')::bigint price from shop_products p join shop_balance v on v.product=p.id where p.id=$1 and v.id=$2 and v.active and v.data->>'enabled'='true' and ${eligible}`,
        [buy.product, buy.variant, buy.quantity],
      );
      check(row, "unavailable");
      cart.items = [
        {
          ...buy,
          ...row,
          total: buy.quantity * Number(row.price),
          available: row.available,
        },
      ];
      cart.subtotal = cart.items[0].total;
    }
    groups.push({
      store,
      seller: ctx.store.display_name,
      ...cart,
      config: labels(cart.config),
    });
  }
  return groups;
}
async function review(b: Buyer, body: unknown, submit: boolean) {
  const { groups, buy, customer } = request.parse(body);
  const selected = groups.map((g) => g.store);
  check(
    new Set(selected).size === selected.length &&
      (!buy || selected.length === 1),
  );
  const rows = buy
    ? [{ store: await productStore(buy.product, buy.variant), line: buy }]
    : await query(
        `select p.store_id store,item.line from shop_baskets b cross join lateral jsonb_array_elements(b.items) item(line) join shop_products p on p.store_id=b.store_id and p.id=(item.line->>'product')::uuid where b.principal=$1 and b.store_id=any($2::uuid[]) and ${eligible}`,
        [owner(b), selected],
      );
  const trusted = groupBaskets(
    rows.map((r) => ({ store: r.store, line: r.line })),
  );
  const plan: Part[] = [],
    quotes = [];
  for (const g of groups) {
    check(trusted.has(g.store), "unavailable");
    const ctx = await context(b, g.store);
    const input = command.parse({
      action: "quote",
      customer,
      buy,
      delivery: g.delivery,
      payment: g.payment,
    });
    check(input.action === "quote");
    const methods = await query(
      "select 1 from order_settings,jsonb_array_elements(config->'delivery') d where store_id=$1 and d->>'id'=$2 and d->>'pickup'='true'",
      [g.store, g.delivery],
    );
    if (methods.length)
      Object.assign(input.customer, {
        region: "",
        town: "",
        address: "",
        landmark: "",
      });
    const { snapshot, quote } = await run(ctx, randomUUID(), input);
    if (submit) check(g.quote === quote, "changed");
    const { name, type } = snapshot.payment;
    quotes.push({
      store: g.store,
      quote,
      ...snapshot,
      payment: { name, type },
      customer: undefined,
    });
    plan.push({
      store: g.store,
      key: randomUUID(),
      seller: snapshot.seller,
      input: { ...input, action: "submit", quote, consent: true },
    });
  }
  return { plan, quotes };
}
async function report(b: Buyer, operation: string) {
  const [parent] = await query(
    "select id from market_checkouts where principal=$1 and operation=$2",
    [owner(b), operation],
  );
  check(parent, "missing");
  const children = await query(
    `select o.id,o.ref,x->>'seller' seller,x->>'store' store,o.state,o.payment,o.fulfilment,o.snapshot,case when o.id is null then a.error end error from market_checkouts c cross join lateral jsonb_array_elements(c.plan) x left join shop_orders o on o.group_id=c.id and o.store_id=(x->>'store')::uuid and o.principal=c.principal left join market_attempts a on a.checkout=c.id and a.store_id=(x->>'store')::uuid where c.id=$1`,
    [parent.id],
  );
  const done = children.filter((c) => c.id).length;
  return {
    operation,
    children,
    status:
      done === children.length
        ? "success"
        : done
          ? "partial"
          : children.every((c) => c.error)
            ? "failed"
            : "pending",
  };
}
async function coordinate(
  b: Buyer,
  operation: string,
  body: Record<string, unknown>,
  resume: boolean,
) {
  const principal = owner(b);
  const load = async () =>
    (
      await query(
        "select * from market_checkouts where principal=$1 and operation=$2",
        [principal, operation],
      )
    )[0];
  let parent = await load();
  if (!resume) {
    check(body.consent === true);
    const normalized = request.parse(body);
    const digest = hash(
      JSON.stringify({
        ...normalized,
        groups: [...normalized.groups].sort((a, b) =>
          a.store.localeCompare(b.store),
        ),
      }),
    );
    if (!parent) {
      const { plan } = await review(b, normalized, true);
      await query(
        "insert into market_checkouts(principal,operation,digest,plan) values($1,$2,$3,$4) on conflict(principal,operation) do nothing",
        [principal, operation, digest, JSON.stringify(plan)],
      );
      parent = await load();
    }
    check(parent.digest === digest, "conflict");
  }
  check(parent, "missing");
  for (const part of parent.plan as Part[]) {
    if (
      (
        await query(
          "select 1 from shop_orders where group_id=$1 and store_id=$2",
          [parent.id, part.store],
        )
      ).length
    )
      continue;
    try {
      await run(await context(b, part.store, parent.id), part.key, part.input);
    } catch (e) {
      await query(
        "insert into market_attempts values($1,$2,$3) on conflict(checkout,store_id) do update set error=excluded.error",
        [parent.id, part.store, cleanError(e)],
      );
    }
  }
  return report(b, operation);
}
export async function execute(
  b: Buyer,
  body: Record<string, unknown>,
  key: string,
  file?: Buffer,
) {
  const a = body.action,
    principal = owner(b);
  check(flag("MARKETPLACE"), "disabled");
  id.parse(key);
  if (a === "mark") {
    const target = id.parse(body.target),
      kind = z.enum(["product", "store", "recent"]).parse(body.kind);
    if (body.remove)
      await query(
        "delete from market_marks where principal=$1 and kind=$2 and target=$3",
        [principal, kind, target],
      );
    else {
      check(
        (
          await query(
            "select 1 from shop_products p where " +
              (kind === "store" ? "p.store_id" : "p.id") +
              "=$1 and " +
              eligible +
              " limit 1",
            [target],
          )
        ).length,
        "missing",
      );
      await query(
        "insert into market_marks values($1,$2,$3,now()) on conflict(principal,kind,target) do update set touched=now()",
        [principal, kind, target],
      );
      if (kind === "recent")
        await query(
          "delete from market_marks where principal=$1 and kind='recent' and target in(select target from market_marks where principal=$1 and kind='recent' order by touched desc offset 12)",
          [principal],
        );
    }
    return { ok: true };
  }
  if (a === "clearRecent") {
    await query(
      "delete from market_marks where principal=$1 and kind='recent'",
      [principal],
    );
    return { ok: true };
  }
  check(
    flag("MARKETPLACE_CHECKOUT") &&
      flag("CHECKOUT") &&
      (b.user || flag("GUEST_CHECKOUT")),
    "disabled",
  );
  if (a === "cart")
    return carts(b, body.buy ? request.shape.buy.parse(body.buy) : undefined);
  if (a === "quote") {
    const { quotes } = await review(b, body, false);
    await signal("review");
    await Promise.all(quotes.map((q) => signal("shop_review", q.store)));
    return quotes;
  }
  if (a === "submit" || a === "resume")
    return coordinate(b, key, body, a === "resume");
  if (a === "recover") return report(b, key);
  if (a === "history")
    return query(
      "select c.operation,c.created,jsonb_array_length(c.plan) expected,count(o.id)::int placed,count(o.id) filter(where o.fulfilment in ('delivered','collected'))::int delivered,coalesce(sum((o.snapshot->>'total')::bigint),0) total,string_agg(o.snapshot->>'seller',', ' order by o.created) sellers from market_checkouts c left join shop_orders o on o.group_id=c.id and o.principal=c.principal where c.principal=$1 group by c.id order by c.created desc limit 21 offset $2",
      [
        principal,
        z
          .int()
          .min(0)
          .max(5000)
          .parse(body.page ?? 0) * 20,
      ],
    );
  if (a === "clear") {
    await query(
      "delete from shop_baskets where principal=any($1::text[]) and store_id=$2",
      [[principal, owner({ guest: b.guest })], id.parse(body.store)],
    );
    return { ok: true };
  }
  if (a === "add" || a === "set") {
    const { store, ...input } = body;
    const s =
      body.quantity === 0
        ? id.parse(store)
        : await productStore(id.parse(body.product), id.parse(body.variant));
    const result = await run(await context(b, s), key, input);
    if (a === "add" && body.quantity) await signal("add", s);
    return result;
  }
  check(
    a === "change" || a === "detail" || a === "reorder" || a === "qr",
    "denied",
  );
  const [o] = await query(
    "select store_id,snapshot#>>'{payment,qr}' qr from shop_orders where principal=$1 and id=$2 and source='market'",
    [principal, id.parse(body.id)],
  );
  check(o, "missing");
  if (a === "detail") {
    // Historical reads remain principal-bound even when a store stops trading.
    const [receipt] = await query(
      `select id,ref,source,revision,created,deadline,state,payment,fulfilment,snapshot
    from shop_orders where id=$1 and principal=$2 and source='market'
    and store_id not in(select s.id ${eligibleStore} and d.is_primary)`,
      [body.id, principal],
    );
    if (receipt) {
      const timeline = await query(
        "select action,after_state,created,note from order_activity where order_id=$1 and action<>'note' order by revision",
        [receipt.id],
      );
      return { ...receipt, timeline, actions: [], readOnly: true };
    }
  }
  return run(
    await context(b, o.store_id),
    key,
    a === "qr" ? { action: "image", id: o.qr } : body,
    file,
  );
}
