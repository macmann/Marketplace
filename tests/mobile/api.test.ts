import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFileSync, readFileSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { developmentOnly } from "../../lib/commerce/development";
import { pool, query } from "../../lib/db";
import { operate } from "../../lib/mobile/operator";
import { templateOf } from "../../lib/mobile/configuration";
import { routes, type Operation } from "../../lib/mobile/routes";
import { codes, type Code } from "../../lib/mobile/contracts";
developmentOnly();
after(() => pool.end());
const api =
  "http://localhost:" +
  Number(process.env.STORE_TEST_PORT || 3030) +
  "/api/v1/";
const app = (n: number) =>
  "00000003-0000-4000-8000-" + String(n).padStart(12, "0");
const spec = JSON.parse(
  readFileSync("contracts/commerce/openapi.json", "utf8"),
);
const ajv = new Ajv2020({ strict: false });
addFormats(ajv);
const models = spec.components.schemas;
for (const key of Object.keys(models)) ajv.addSchema(models[key], key);
async function call(
  op: Operation,
  a: number | string = 1,
  options: {
    body?: object;
    token?: string;
    error?: Code;
    target?: string;
    q?: string;
    tag?: string;
    capture?: string;
    unchanged?: boolean;
  } = {},
) {
  const id = typeof a === "number" ? app(a) : a;
  const { body, token, error, target, q, tag, capture, unchanged } = options;
  const r = routes[op],
    path = r.path
      .replace("{applicationId}", id)
      .replace(/\{(storeId|sessionId)\}/, target || "");
  const url =
    api + path + (r.response === "Bootstrap" ? "?build=" + (q ?? 10) : "");
  const res = await fetch(url, {
    method: r.method,
    redirect: "error",
    headers: {
      "X-Application-Id": id,
      "X-Native-Build": "10",
      "Content-Type": "application/json",
      ...(token ? { authorization: "Bearer " + token } : {}),
      ...(tag ? { "If-None-Match": tag } : {}),
    },
    body: JSON.stringify(body),
  });
  assert.equal(
    res.status,
    unchanged ? 304 : error ? codes[error] : 200,
    op + " " + res.headers.get("x-request-id"),
  );
  assert.match(res.headers.get("cache-control")!, /private/);
  if (unchanged) {
    assert.equal(await res.text(), "");
    return;
  }
  assert.match(res.headers.get("content-type")!, /application\/json/);
  const json = await res.json();
  const operation = spec.paths["/" + r.path][r.method.toLowerCase()];
  const key = error
    ? "Error"
    : operation.responses[200].content["application/json"].schema.$ref
        .split("/")
        .pop();
  assert.equal(ajv.validate(key, json), true, ajv.errorsText());
  assert.equal(json.meta.requestId, res.headers.get("x-request-id"));
  if (error) assert.equal(json.error.code, error);
  if (capture && process.env.CAPTURE_MOBILE && r.response === "Bootstrap")
    writeFileSync(
      "contracts/commerce/examples/" + capture + ".json",
      JSON.stringify(json, null, 2) + "\n",
    );
  return { ...json.data, tag: res.headers.get("etag"), items: json.data };
}
const password = process.env.FIXTURE_PASSWORD!;
const login = (a: number | string, name = "ordinary") =>
  call("login", a, { body: { email: name + "@wl.invalid", password } });
const refresh = (refreshToken: string, error?: Code) =>
  call("refresh", 1, { body: { refreshToken }, error });
test("public projections, iOS, merchant defaults and cache partitioning", async () => {
  await call("health");
  const x = await call("bootstrap", 1, { capture: "xyz-bootstrap" }),
    b = await call("bootstrap", 2, { capture: "abc-bootstrap" }),
    i = await call("bootstrap", 4, { capture: "ios-bootstrap" }),
    m = await call("bootstrap", 3, { capture: "merchant-bootstrap" });
  assert.equal(i.application.platform, "IOS");
  assert.equal(i.store.id, x.store.id);
  assert.equal(m.store, null);
  assert.equal(m.branding.primaryColor, "#136652");
  assert.equal(x.branding.primaryColor, "#953c60");
  assert.equal(b.branding.primaryColor, "#16558a");
  assert.equal(x.layout.templateId, "boutique");
  assert.equal(b.layout.templateId, "catalog");
  assert.equal(b.localization.defaultLocale, "my");
  assert.equal(x.localization.defaultLocale, "en");
  assert.equal(
    (await call("store", 1, { target: x.store.id })).domain,
    "xyz.localhost",
  );
  const { tag } = await call("configuration");
  assert.ok(tag);
  await call("configuration", 1, { tag, unchanged: true });
  assert.equal(
    (await call("configuration", 1, { tag, q: "10&locale=my" })).localization
      .selectedLocale,
    "my",
  );
  assert.equal(
    (await call("configuration", 1, { tag, q: "9" })).state,
    "UPDATE_RECOMMENDED",
  );
  await call("configuration", 2, { tag });
});
test("build, schema, components, platform and availability gates", async () => {
  await call("bootstrap", 1, {
    q: "1",
    error: "UPDATE_REQUIRED",
    capture: "update-required",
  });
  for (const q of [
    "10&schemas=2",
    "10&templates=unknown.v1",
    "10&engine=0.1.1",
  ])
    await call("bootstrap", 1, { q, error: "CONFIGURATION_UNAVAILABLE" });
  await call("bootstrap", 1, {
    q: "10&platform=IOS",
    error: "INVALID_REQUEST",
  });
  await call("bootstrap", 1, { q: "0", error: "VALIDATION_ERROR" });
  for (const a of [randomUUID(), 5, 6])
    await call("bootstrap", a, {
      error: "APPLICATION_UNAVAILABLE",
      capture: a === 6 ? "application-unavailable" : undefined,
    });
  await call("bootstrap", 7, { error: "APPLICATION_RETIRED" });
  assert.throws(() =>
    templateOf({
      templateId: "catalog",
      templateVersion: 1,
      sections: ["StoreHeader", "WebView"],
    }),
  );
  const q = "10&templates=boutique.v1";
  assert.equal(
    (await call("bootstrap", 8, { q, capture: "configuration-fallback" }))
      .selection,
    "PREVIOUS",
  );
  assert.equal((await call("bootstrap", 2, { q })).selection, "DEFAULT");
});
test("admin only immutable registration, publication race, recovery and suspension", async () => {
  const [{ id: actor }] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  const [{ id: user }] = await query(
    "select id from users where email='xyz@wl.invalid'",
  );
  const storeId = (await call("bootstrap")).store.id;
  const input = {
    action: "register",
    name: "Test",
    identifier: "online.zaysine.shops.test" + randomUUID().replaceAll("-", ""),
    channel: "PRODUCTION",
    audience: "CUSTOMER",
    platform: "ANDROID",
    storeId,
  };
  await assert.rejects(operate(user, input));
  await assert.rejects(operate(actor, { ...input, storeId: undefined }));
  await assert.rejects(operate(actor, { ...input, audience: "MERCHANT" }));
  const result = await operate(actor, input);
  assert.ok("id" in result);
  const id = result.id!;
  await assert.rejects(operate(actor, input));
  await operate(actor, { ...input, platform: "IOS" });
  await assert.rejects(
    query(
      "update mobile_applications set store_id=(select id from stores where slug='abc') where id=$1",
      [id],
    ),
  );
  const act = (action: string, data: object = {}) =>
    operate(actor, { id, action, ...data });
  assert.throws(() => act("draft", { template: "invalid" }));
  await act("draft", { template: "boutique.v1" });
  await act("publish", { revision: 1 });
  await act("status", { status: "ACTIVE" });
  const start = await call("bootstrap", id);
  for (let n = 0; n < 2; n++) await act("draft", { template: "catalog.v1" });
  const both = await Promise.allSettled(
    [2, 3].map((revision) => act("publish", { revision })),
  );
  assert.equal(both.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    (await call("bootstrap", id, { tag: start.tag })).layout.templateId,
    "catalog",
  );
  await act("recover", { revision: 1 });
  const { tag, layout } = await call("bootstrap", id);
  assert.equal(layout.templateId, "boutique");
  const history = await act("history");
  assert.ok("history" in history && history.history?.length === 4);
  await act("maintenance", { value: true });
  await call("bootstrap", id, { tag, error: "MAINTENANCE" });
  await act("maintenance", { value: false });
  const token = (await login(id, "viewer")).accessToken;
  const q =
    "10&engine=2.0.0&schemas=1,2&templates=boutique.v1,catalog.v1,luxe.v1,market.v1";
  const header = { type: "Header", id: "head" },
    info = { type: "Information", id: "about" },
    row = { type: "Products", id: "products", source: "offers", maxItems: 4 };
  for (const bad of [
    header,
    { ...row, variant: "list" },
    { ...row, maxItems: 13 },
    { ...row, destination: "checkout" },
    { ...row, type: "Script" },
  ])
    await assert.rejects(async () =>
      act("draft", { template: "luxe.v1", composition: [header, bad, info] }),
    );
  await act("draft", { template: "luxe.v1", composition: [header, row, info] });
  await act("publish", { revision: 5 });
  const switched = await call("bootstrap", id, { q, tag, capture: "luxe-v2" });
  assert.equal(switched.schemaVersion, 2);
  assert.deepEqual(switched.layout.composition, [header, row, info]);
  assert.equal(switched.application.id, id);
  await call("bootstrap", id, { q, tag: switched.tag, unchanged: true });
  await call("me", id, { token });
  for (const legacy of [
    "10",
    q.replace("2.0.0", "1.0.0"),
    q.replace("1,2", "1"),
  ]) {
    const older = await call("bootstrap", id, { q: legacy });
    assert.equal(older.selection, "PREVIOUS");
    assert.equal(older.schemaVersion, 1);
  }
  await act("draft", { template: "market.v1" });
  await act("publish", { revision: 6 });
  assert.equal(
    (await call("bootstrap", id, { q })).layout.templateId,
    "market",
  );
  await act("recover", { revision: 5 });
  assert.deepEqual(
    (await call("bootstrap", id, { q })).layout,
    switched.layout,
  );
  await act("status", { status: "SUSPENDED" });
  await call("bootstrap", id, { tag, error: "APPLICATION_UNAVAILABLE" });
  await act("status", { status: "ACTIVE" });
  await call("me", id, { token, error: "SESSION_REVOKED" });
  await act("status", { status: "RETIRED" });
  await assert.rejects(act("status", { status: "ACTIVE" }));
});
test("current business state overrides cached and historical presentation", async () => {
  const q = "10&templates=boutique.v1",
    x = await call("bootstrap", 8, { q });
  const token = (await login(1, "xyz")).accessToken;
  try {
    await query("UPDATE stores SET display_name='Renamed' WHERE slug='xyz'");
    await query(
      "UPDATE store_domains SET hostname='renamed.localhost' WHERE hostname='xyz.localhost'",
    );
    const changed = await call("bootstrap", 8, { q, tag: x.tag });
    assert.equal(changed.store.id, x.store.id);
    assert.equal(changed.store.name, "Renamed");
    assert.equal(changed.store.domain, "renamed.localhost");
    await query(
      "UPDATE store_domains SET active=false WHERE hostname='renamed.localhost'",
    );
    await call("bootstrap", 8, { q, tag: x.tag, error: "STORE_UNAVAILABLE" });
    await query(
      "UPDATE store_domains SET active=true WHERE hostname='renamed.localhost'",
    );
    const status = "SUSPENDED";
    await query("UPDATE stores SET status=$1 WHERE slug='xyz'", [status]);
    await call("bootstrap", 8, {
      q,
      tag: x.tag,
      error: "STORE_UNAVAILABLE",
      capture: "store-unavailable",
    });
  } finally {
    await query(
      "UPDATE store_domains SET active=true,hostname='xyz.localhost' WHERE hostname='renamed.localhost'",
    );
    await query(
      "UPDATE stores SET status='ACTIVE',display_name=$1 WHERE slug='xyz'",
      [x.store.name],
    );
  }
  await call("me", 1, { token, error: "SESSION_REVOKED" });
});
test("shared registration, verification, password changes and suspension", async () => {
  const name = randomUUID(),
    email = name + "@wl.invalid",
    body = { email, password };
  await call("register", 1, { body: { ...body, name: "Test User" } });
  await call("login", 1, { body, error: "VERIFICATION_REQUIRED" });
  await call("login", 1, {
    body: { email, password: "invalid" },
    error: "INVALID_CREDENTIALS",
  });
  await query("UPDATE users SET email_verified=true WHERE email=$1", [email]);
  for (const change of ["suspended=true", "password_hash=null"]) {
    const token = (await login(1, name)).accessToken;
    await query("UPDATE users SET " + change + " WHERE email=$1", [email]);
    await call("me", 1, { token, error: "SESSION_REVOKED" });
    await query("UPDATE users SET suspended=false WHERE email=$1", [email]);
  }
});
test("expiry, rotation and concurrent replay revoke the winner", async () => {
  const s = await login(1);
  await query("UPDATE mobile_sessions SET access_until=now() WHERE id=$1", [
    s.sessionId,
  ]);
  await call("me", 1, { token: s.accessToken, error: "SESSION_EXPIRED" });
  const next = await refresh(s.refreshToken);
  await refresh(s.refreshToken, "SESSION_REVOKED");
  await refresh(next.refreshToken, "SESSION_REVOKED");
  const other = await login(1);
  await query(
    "UPDATE mobile_sessions SET access_until=now(),expires_at=now() WHERE id=$1",
    [other.sessionId],
  );
  await refresh(other.refreshToken, "SESSION_EXPIRED");
  const concurrent = await login(1);
  const results = await Promise.all(
    [1, 2].map(() =>
      fetch(api + "auth/refresh", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Application-Id": app(1),
          "X-Native-Build": "10",
        },
        body: JSON.stringify({ refreshToken: concurrent.refreshToken }),
      }),
    ),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 401]);
  await refresh(
    (await results.find((r) => r.ok)!.json()).data.refreshToken,
    "SESSION_REVOKED",
  );
});
test("session inventory, ownership, app scope and logout", async () => {
  const a = await login(1),
    token = a.accessToken,
    b = await login(1),
    c = await login(2),
    d = await login(1, "staff");
  await call("me", 2, { token, error: "AUTHENTICATION_REQUIRED" });
  await call("stores", 1, { token, error: "PERMISSION_DENIED" });
  assert.equal(
    (await call("sessions", 1, { token })).items.filter(
      (s: { current: boolean }) => s.current,
    ).length,
    1,
  );
  for (const target of [c.sessionId, d.sessionId])
    await call("deleteSession", 1, { target, token, error: "NOT_FOUND" });
  await call("deleteSession", 1, { target: b.sessionId, token });
  await refresh(b.refreshToken, "SESSION_REVOKED");
  await call("logoutAll", 1, { token });
  await refresh(a.refreshToken, "SESSION_REVOKED");
  await call("me", 2, { token: c.accessToken });
  await call("logout", 2, { token: c.accessToken });
  await call("me", 2, { token: c.accessToken, error: "SESSION_REVOKED" });
});
test("merchant access follows live memberships, including revocation", async () => {
  const target = (await call("bootstrap")).store.id;
  for (const [name, count] of [
    ["ordinary", 0],
    ["paused", 0],
    ["abc", 1],
    ["manager", 2],
  ] as const) {
    const token = (await login(3, name)).accessToken;
    assert.equal((await call("stores", 3, { token })).items.length, count);
    await call("merchantStore", 3, {
      token,
      target,
      error: count === 2 ? undefined : "MEMBERSHIP_REQUIRED",
    });
    if (count === 2) {
      assert.equal(
        (await call("permissions", 3, { target, token })).role,
        "MANAGER",
      );
      const set = (status: string) =>
        query(
          "UPDATE store_memberships SET status=$1 WHERE store_id=$2 AND user_id=(SELECT id FROM users WHERE email='manager@wl.invalid')",
          [status, target],
        );
      try {
        await set("REVOKED");
        await call("permissions", 3, {
          target,
          token,
          error: "MEMBERSHIP_REQUIRED",
        });
      } finally {
        await set("ACTIVE");
      }
    }
  }
});
