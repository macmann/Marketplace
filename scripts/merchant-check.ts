import assert from "node:assert/strict";
import { randomUUID as uid, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { developmentOnly } from "../lib/commerce/development";
import { pool, query } from "../lib/db";
import { processOne } from "../lib/imports/worker";
import { list } from "../lib/catalogue/read";
import { run } from "../lib/orders/service";
import { resolve } from "../lib/commerce/stores";
import { execute } from "../lib/market/checkout";
developmentOnly();
const origin = process.env.APP_URL!;
assert.equal(origin, "http://localhost:3030");
const base = origin + "/api/v1/",
  app = "00000003-0000-4000-8000-000000000003",
  customerApp = app.slice(0, -1) + "1";
const times: Record<string, number[]> = {};
async function http(
  path: string,
  body?: object,
  token = "",
  headers: Record<string, string> = {},
  status = 200,
  application = app,
) {
  const start = performance.now();
  const r = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: {
      "x-application-id": application,
      "X-Native-Build": "10",
      "content-type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...headers,
    },
    body:
      body instanceof Buffer ? body : body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json();
  const action =
    headers["x-merchant-service"] === "estimate"
      ? "estimate"
      : body instanceof Buffer
        ? "media"
        : (body as { action?: string })?.action || path;
  assert.equal(r.status, status, action + " " + r.status + " " + j.error?.code);
  if (status === 200) (times[action] ??= []).push(performance.now() - start);
  return j.data;
}
const login = (application = app) =>
  http(
    "auth/login",
    { email: "xyz@wl.invalid", password: process.env.FIXTURE_PASSWORD },
    "",
    {},
    200,
    application,
  );
try {
  const first = await login(),
    old = await http("auth/refresh", { refreshToken: first.refreshToken });
  await http("auth/refresh", { refreshToken: first.refreshToken }, "", {}, 401);
  await http("auth/me", undefined, old.accessToken, {}, 401);
  const session = await login(),
    token = session.accessToken;
  const { id: user, audience } = await http("auth/me", undefined, token);
  assert.equal(audience, "MERCHANT");
  const store = (await resolve("xyz.localhost"))!,
    s = store.id,
    other = (await resolve("abc.localhost"))!;
  const call = (
    service: string,
    p: object,
    status = 200,
    storeId = s,
    key: string = uid(),
    bearer = token,
    headers = {},
  ) =>
    http(
      "merchant/command",
      p,
      bearer,
      {
        "x-merchant-account": user,
        "x-merchant-store": storeId,
        "idempotency-key": key,
        "x-merchant-service": service,
        ...headers,
      },
      status,
    );
  const context = { action: "context" };
  const ctx = await call("business", context);
  assert.equal(ctx.role, "OWNER");
  await call("business", context, 403, other.id);
  await call(
    "business",
    context,
    401,
    s,
    uid(),
    (await login(customerApp)).accessToken,
  );
  await call("business", context, 403, s, uid(), token, { origin });
  await call("business", context, 403, s, uid(), token, {
    "x-merchant-account": uid(),
  });
  await call("business", context, 403, s, uid(), token, {
    "x-application-id": customerApp,
  });
  const sale = {
    action: "sale",
    method: "cash",
    confirmed: true,
    tender: 100000,
    lines: [
      {
        variant: (await call("business", { action: "search", q: "KM" }))[0]
          .variant,
        expected: 35000,
        quantity: 2,
      },
    ],
  };
  const [member] = await query(
    "insert into store_memberships(store_id,user_id,role,created_by) values ($1,$2,'STAFF',$2) returning id",
    [other.id, user],
  );
  try {
    await query("insert into business_access values($1,$2,'cashier',1)", [
      other.id,
      member.id,
    ]);
    assert.equal((await http("merchant/stores", undefined, token)).length, 2);
    assert.equal(
      (await call("business", context, 200, other.id)).role,
      "cashier",
    );
    await call(
      "business",
      { action: "report", from: ctx.today, to: ctx.today },
      403,
      other.id,
    );
    await call("products", { action: "list" }, 403, other.id);
    await call("business", sale, 409, other.id);
    await query("update business_access set preset='none' where member=$1", [
      member.id,
    ]);
    await call("business", sale, 403, other.id);
    await query("update store_memberships set role='FULFILMENT' where id=$1", [
      member.id,
    ]);
    assert.equal(
      (await call("business", context, 200, other.id)).role,
      "FULFILMENT",
    );
    await call("orders", { action: "inbox" }, 200, other.id);
    await call("business", sale, 403, other.id);
    await query("update store_memberships set role='VIEWER' where id=$1", [
      member.id,
    ]);
    await query("update business_access set preset='report' where member=$1", [
      member.id,
    ]);
    const summary = await call(
      "business",
      { action: "report", from: ctx.today, to: ctx.today },
      200,
      other.id,
    );
    assert(!summary.estimate);
    await call("business", sale, 403, other.id);
    await query("update store_memberships set status='REVOKED' where id=$1", [
      member.id,
    ]);
    await call("business", context, 403, other.id);
  } finally {
    await query("delete from business_access where member=$1", [member.id]);
    await query("delete from store_memberships where id=$1", [member.id]);
  }
  console.log(
    "Auth, refresh reuse, customer rejection and tenant revocation passed",
  );
  const key = uid();
  const preview = await call("estimate", sale);
  assert.equal(preview.total, 70000);
  assert.equal(preview.change, 30000);
  const paid = await call("business", sale, 200, s, key);
  assert.equal(paid.change, 30000);
  assert.deepEqual(
    await call("business", { action: "recover", operation: key }),
    paid,
  );
  assert.deepEqual(await call("business", sale, 200, s, key), paid);
  assert.equal(
    +(await call("business", { action: "receipt", id: paid.id })).collected,
    70000,
  );
  await call("business", { ...sale, tender: 110000 }, 409, s, key);
  async function journey(
    s: string,
    customerApp: string,
    token: string,
    call: typeof commandForStore,
  ) {
    const ctx = await call("business", context);
    const [groupRow] = await call("catalogue", {
      action: "collection",
      name: "Summer " + uid().slice(0, 5),
      visible: true,
      position: 0,
    });
    const edit = {
      action: "collection",
      id: groupRow.id,
      revision: groupRow.revision,
      name: "Summer " + groupRow.id.slice(0, 6),
      visible: true,
      position: 1,
    };
    await call("catalogue", edit);
    await call("catalogue", edit, 409);
    const file = await readFile("public/studio/shop3.webp");
    const media = await call("attachment", file, 200, s, uid(), token, {
      "content-type": "image/webp",
    });
    const cmd = {
      action: "submit",
      media: [media.id],
      reference: "",
      caption:
        "Korea Design အသစ်လေးရောက်ပါပြီ\n၃၅၀၀၀ ကျပ်\nBlack White Pink\nS M L XL" +
        (s === store.id ? " " + uid().slice(0, 6) : ""),
      consent: true,
    };
    const job = await call("imports", cmd);
    assert.equal((await call("imports", cmd)).id, job.id);
    await processOne();
    const { job: details } = await call("imports", {
      action: "history",
      id: job.id,
    });
    assert(details.suggestions?.items?.length, details.state);
    const draft = {
      action: "draft",
      slot: 0,
      id: job.id,
      media: cmd.media,
      name: "Pilot dress",
      price: 35000,
    };
    const { product } = await call("imports", draft);
    assert.equal((await call("imports", draft)).product, product);
    const read = async () =>
      (await call("products", { action: "list", id: product })).products[0];
    const before = await read();
    assert.equal(before.status, "draft");
    const payload = {
      action: "save",
      publish: true,
      id: product,
      revision: before.revision,
      reviewed: true,
      product: {
        name: before.name,
        price: 35000,
        media: cmd.media,
        category: "fashion",
        collections: [groupRow.id],
        channels: { app: true, web: true, market: true },
        variants: before.variants.map((v: { id: string; label: string }) => ({
          id: v.id,
          label: v.label,
          availability: "available",
          tracked: true,
        })),
      },
    };
    await call("catalogue", payload);
    await call("catalogue", payload, 409);
    assert.deepEqual((await read()).collections, [groupRow.id]);
    const bulk = {
      action: "bulk",
      operation: "available",
      items: [{ id: product, revision: (await read()).revision }],
    };
    await call("catalogue", bulk);
    await call("catalogue", bulk, 409);
    const buy = {
      product,
      variant: (await read()).variants[0].id,
      quantity: 1,
    };
    await call("catalogue", {
      action: "adjust",
      move: {
        variant: buy.variant,
        kind: "receive",
        quantity: 10,
        reason: "Pilot",
      },
    });
    for (const channel of ["market", "app"] as const)
      assert.equal(
        (await list(s, channel, { id: product })).products[0].name,
        "Pilot dress",
      );
    const customer = {
      name: "Pilot",
      phone: "09123456789",
      town: "Hlaing",
      region: "Yangon",
      address: "Test",
      notes: "",
    };
    const req = { buy, customer, payment: "p0", delivery: "d0" };
    const cart = randomBytes(32).toString("base64url");
    const order = (command: object) =>
      http(
        "orders",
        { command },
        "",
        { "x-cart-token": cart, "idempotency-key": uid() },
        200,
        customerApp,
      );
    const { quote } = await order({ ...req, action: "quote" });
    const created = await order({
      ...req,
      action: "submit",
      consent: true,
      quote,
    });
    const inspect = () => call("orders", { action: "inspect", id: created.id });
    for (const operation of [
      "accept",
      "prepare",
      "dispatch",
      "deliver",
      "cash",
      "complete",
    ]) {
      const state = await inspect();
      assert(state.actions.includes(operation), JSON.stringify(state.actions));
      const mutation = {
        action: "change",
        operation,
        id: created.id,
        revision: state.revision,
      };
      const op = uid();
      const saved = await call("orders", mutation, 200, s, op);
      assert.deepEqual(await call("orders", mutation, 200, s, op), saved);
    }
    assert.equal(
      (await order({ action: "detail", id: created.id })).state,
      "completed",
    );
    assert.equal(+(await read()).variants[0].available, 9);
    assert.equal((await inspect()).source, "app");
    const report = { action: "report", from: ctx.today, to: ctx.today };
    assert(
      (await call("business", report)).products.some(
        (r: { name: string }) => r.name === "Pilot dress",
      ),
    );
    console.log(
      "Simulation, explicit publication, app checkout, native API fulfilment, analytics passed",
    );
    for (const detail of ["Messenger", "TikTok"]) {
      const row = await call("business", {
        action: "order",
        method: "cash",
        confirmed: detail === "TikTok",
        pickup: false,
        fee: 2000,
        customer: {
          name: "Pilot",
          address: "Test",
          phone: customer.phone,
          town: "Hlaing",
        },
        detail,
        lines: [{ name: "Bag", quantity: 1, price: 20000 }],
      });
      assert.equal(
        (await call("orders", { action: "inbox", filter: detail })).orders[0]
          .id,
        row.id,
      );
    }
    const g = { store: s, payment: "p0", delivery: "d0" };
    const buyer = { guest: uid() };
    const [group] = await execute(
      buyer,
      { action: "quote", groups: [g], buy, customer },
      uid(),
    );
    await execute(
      buyer,
      {
        action: "submit",
        consent: true,
        groups: [{ ...g, quote: group.quote }],
        buy,
        customer,
      },
      uid(),
    );
    assert(
      (await call("orders", { action: "inbox", filter: "market" })).orders
        .length,
    );

    const analytics = await call("business", report);
    assert(
      analytics.channels.some(
        (row: { source: string }) => row.source === "market",
      ),
    );
    return { buy, req, buyer, g, customer, report };
  }
  const commandForStore = call;
  const [rose] = await query(
    "select id,store_id from mobile_applications where identifier='online.zaysine.shops.goldenrose' and platform='ANDROID'",
  );
  const operator = await http("auth/login", {
    email: "operator@wl.invalid",
    password: process.env.FIXTURE_PASSWORD,
  });
  const manager = await http("auth/me", undefined, operator.accessToken);
  await journey(
    rose.store_id,
    rose.id,
    operator.accessToken,
    (
      service,
      p,
      status = 200,
      storeId = rose.store_id,
      key = uid(),
      bearer = operator.accessToken,
      headers = {},
    ) =>
      call(service, p, status, storeId, key, bearer, {
        "x-merchant-account": manager.id,
        ...headers,
      }),
  );
  await http("auth/logout", {}, operator.accessToken);
  const { buy, req, buyer, g, customer, report } = await journey(
    s,
    customerApp,
    token,
    call,
  );
  const last = {
    ...buy,
    product: (await call("business", { action: "search", q: "KM" }))[0].product,
    variant: sale.lines[0].variant,
  };
  const qty = +(
    await query("select available from shop_balance where id=$1", [
      last.variant,
    ])
  )[0].available;
  await call("catalogue", {
    action: "adjust",
    move: {
      variant: last.variant,
      kind: "correction",
      decrease: true,
      quantity: qty - 1,
      reason: "Fixture",
    },
  });
  const direct = async (channel: "app" | "web") => {
    const c = { store, guest: uid(), channel, merchant: false };
    const args = { ...req, buy: last };
    const { quote } = await run(c, uid(), { ...args, action: "quote" });
    return () =>
      run(c, uid(), { ...args, action: "submit", quote, consent: true });
  };
  const [web, android] = await Promise.all([direct("web"), direct("app")]);
  const [final] = await execute(
    buyer,
    { action: "quote", groups: [g], buy: last, customer },
    uid(),
  );
  const race = await Promise.allSettled([
    web(),
    android(),
    execute(
      buyer,
      {
        action: "submit",
        consent: true,
        groups: [{ ...g, quote: final.quote }],
        buy: last,
        customer,
      },
      uid(),
    ),
    call("business", { ...sale, lines: [{ ...sale.lines[0], quantity: 1 }] }),
  ]);
  if (race[3].status === "rejected")
    assert.match(String(race[3].reason), /409 (STOCK|CONFLICT|CHANGED)/i);
  assert.equal(
    race.filter((v) => v.status === "fulfilled" && v.value.status !== "failed")
      .length,
    1,
  );
  assert.equal(
    +(
      await query("select available from shop_balance where id=$1", [
        last.variant,
      ])
    )[0].available,
    0,
  );
  await call("catalogue", {
    action: "adjust",
    move: {
      variant: last.variant,
      kind: "receive",
      quantity: 100,
      reason: "Fixture",
    },
  });
  for (let i = 0; i < 20; i++) {
    await call("business", context);
    await call("business", report);
    await call("products", { action: "list", q: "Dress" });
    await call("orders", { action: "inbox" });
    await call("business", sale);
  }
  await http("auth/logout-all", {}, token);
  await call("business", context, 401);
  for (const [name, list] of Object.entries(times)) {
    list.sort((a, b) => a - b);
    console.log(
      name,
      list.length,
      ...(list.length >= 20 ? [0.5, 0.95] : [1]).map((p) =>
        list[Math.ceil(list.length * p) - 1].toFixed(1),
      ),
    );
  }
  console.log("Merchant transport passed");
} finally {
  await pool.end();
}
