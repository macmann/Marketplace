import assert from "node:assert/strict";
import { randomBytes, randomUUID as uid } from "node:crypto";
import { pool, query } from "../lib/db";
import { developmentOnly } from "../lib/commerce/development";
developmentOnly();
const origin = "http://localhost:3030",
  tenant = "goldenrose.localhost:3030";
const guest = () => randomBytes(32).toString("base64url");
try {
  const [app] = await query(
    "select id,store_id from mobile_applications where identifier='online.zaysine.shops.goldenrose' and platform='ANDROID'",
  );
  const [nova] = await query(
    "select id from mobile_applications where identifier='online.zaysine.shops.novatech' and platform='ANDROID'",
  );
  const [variant] = await query(
    "select v.id variant,p.id product from shop_variants v join shop_products p on v.product=p.id where p.store_id=$1 and p.status='published' and v.active and v.stock>2 order by v.stock desc limit 1",
    [app.store_id],
  );
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Application-Id": app.id,
    "X-Native-Build": "10",
    "X-Cart-Token": guest(),
  };
  const post = async (
    path: string,
    body: object,
    extra: Record<string, string> = {},
    status = 200,
  ) => {
    const r = await fetch(origin + "/api/v1/" + path, {
      method: "POST",
      headers: { ...headers, "Idempotency-Key": uid(), ...extra },
      body: JSON.stringify(body),
    });
    const data = await r.json();
    assert.equal(
      r.status,
      status,
      path + " " + r.status + " " + data.error?.code,
    );
    if (path === "orders")
      assert(r.headers.get("cache-control")?.includes("no-store"));
    return data.data;
  };
  const call = (
    command: object,
    extra?: Record<string, string>,
    status?: number,
  ) => post("orders", { command }, extra, status);
  const cart = { action: "cart" };
  const add = { action: "add", ...variant, quantity: 1 };
  await call(add);
  await call(add);
  assert.equal((await call(cart)).items[0].quantity, 2);
  assert.equal(
    (await call(cart, { "X-Application-Id": nova.id })).items.length,
    0,
  );
  await call(add, { "X-Application-Id": nova.id }, 409);
  await call(cart, { Origin: "http://" + tenant }, 403);
  const login = await post("auth/login", {
    email: "ordinary@wl.invalid",
    password: process.env.FIXTURE_PASSWORD,
  });
  headers.Authorization = "Bearer " + login.accessToken;
  const merged = await call(cart);
  assert.equal(merged.guest, false);
  assert(
    merged.items.some(
      (i: { variant: string }) => i.variant === variant.variant,
    ),
  );
  await call({ action: "inbox" }, { "X-Order-Management": "1" }, 403);
  await call({ action: "clear" });
  const pickup = {
    customer: {
      name: "Demo",
      phone: "09123456789",
      town: "",
      region: "",
      address: "",
      notes: "",
    },
    payment: "p1",
    delivery: "d1",
    buy: { ...variant, quantity: 1 },
  };
  const { quote } = await call({ action: "quote", ...pickup });
  const submit = { action: "submit", quote, consent: true, ...pickup };
  const key = uid();
  const original = await call(submit, { "Idempotency-Key": key });
  assert.deepEqual(await call({ action: "recover", id: key }), original);
  const detail = { action: "detail", id: original.id };
  const order = await call(detail);
  assert.equal(order.source, "app");
  assert.equal(order.snapshot.payment.type, "pickup");
  await call({ ...submit, source: "POS" }, {}, 409);
  await call(
    { action: "change", operation: "accept", id: original.id, revision: 1 },
    {},
    409,
  );
  await call({
    action: "change",
    operation: "cancel",
    id: original.id,
    revision: 1,
  });
  delete headers.Authorization;
  await call(detail, {}, 404);
  assert.equal((await call(cart)).items.length, 0);
  console.log(
    "Passed signed-in mobile HTTP purchase, guest merge, recovery, cancellation, spoofing and application isolation",
  );
} finally {
  await pool.end();
}
