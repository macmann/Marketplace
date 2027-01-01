import { stagingHost, stagingOnly } from "../lib/staging";
import { pool, query } from "../lib/db";
import { randomBytes, randomUUID as uid } from "node:crypto";
import { readFile, writeFile, lstat } from "node:fs/promises";
import { isAbsolute, resolve as path } from "node:path";
import { hash } from "bcryptjs";
import { passwordUser } from "../lib/auth";
import { administer, resolve } from "../lib/commerce/stores";
import { operate } from "../lib/mobile/operator";
import { execute } from "../lib/catalogue/service";
import { upload } from "../lib/catalogue/media";
import { run } from "../lib/orders/service";
import { execute as market } from "../lib/market/checkout";
import { search } from "../lib/market/search";
import { report } from "../lib/market/analytics";
import { business } from "../lib/business/service";
import { download } from "../lib/builds/storage";
import assert from "node:assert/strict";
const e = process.env;
const action = process.argv[2];
const file = e.STAGING_ACCOUNTS!;
const shops = ["goldenrose", "novatech"];
const names = ["operator", "buyer", ...shops, "staff"];
const email = (key: string) => key + "@staging.invalid";
const host = (slug: string) => slug + "." + stagingHost;
async function register(
  actor: string,
  slug: string,
  name: string,
  storeId?: string,
) {
  const id = uid();
  await operate(
    actor,
    {
      action: "register",
      name,
      platform: "ANDROID",
      channel: "PRODUCTION",
      audience: storeId ? "CUSTOMER" : "MERCHANT",
      identifier: "online.zaysine." + (storeId ? "shops." + slug : "merchant"),
      storeId,
    },
    id,
  );
  const draft = await operate(actor, {
    action: "draft",
    id,
    template: slug === "novatech" ? "catalog.v1" : "boutique.v1",
  });
  assert("revision" in draft);
  await operate(actor, { action: "publish", id, revision: draft.revision });
  await operate(actor, { action: "status", id, status: "ACTIVE" });
}
async function product(slug: string, actor: string, label: string) {
  const store = await resolve(host(slug));
  assert(store);
  const rose = slug === "goldenrose";
  const bytes = await readFile(
    "public/studio/shop" + (rose ? 3 : 27) + ".webp",
  );
  const media = await upload(
    store,
    actor,
    new File([new Uint8Array(bytes)], "fixture.webp", { type: "image/webp" }),
    {},
  );
  await execute(store, actor, uid(), {
    action: "save",
    publish: true,
    product: {
      name: label,
      price: 42000,
      media: [media.id],
      category: rose ? "fashion" : "electronics",
      channels: { web: true, app: true, market: true },
      variants: [{ label: "Standard", tracked: true, initial: 10 }],
    },
  });
  const [item] = await query(
    "select id,revision from shop_products where store_id=$1 and data->>'name'=$2 and status='published'",
    [store.id, label],
  );
  assert(item);
  return item;
}
async function init() {
  assert(
    !(await query("select 1 from users union all select 1 from stores limit 1"))
      .length,
    "Empty seeded staging database required",
  );
  const passwords = Object.fromEntries(
    names.map((k) => [k, randomBytes(24).toString("base64url")]),
  );
  await writeFile(file, JSON.stringify(passwords), { flag: "wx", mode: 0o600 });
  const ids: Record<string, string> = {};
  for (const k of names) {
    const [u] = await query(
      "insert into users(name,email,password_hash,role,email_verified) values($1,$2,$3,$4,true) returning id",
      [
        "Staging " + k,
        email(k),
        await hash(passwords[k], 12),
        k === "operator" ? "ADMIN" : "USER",
      ],
    );
    ids[k] = u.id;
  }
  const admin = ids.operator;
  await register(admin, "merchant", "Staging Merchant");
  for (const slug of shops) {
    const owner = ids[slug],
      name =
        slug === "goldenrose" ? "Golden Rose STAGING" : "Nova Tech STAGING";
    await administer(admin, { action: "create", slug, name, owner });
    await administer(admin, { action: "ACTIVE", slug });
    await administer(admin, {
      action: "member",
      slug,
      member: { user: ids.staff, role: "STAFF", status: "ACTIVE" },
    });
    const [s] = await query(
      "update stores set marketplace_visible=true,logo=$2,brand_revision=brand_revision+1 where slug=$1 returning id,catalogue_revision",
      [
        slug,
        await readFile(
          "public/studio/shop" + (slug === "goldenrose" ? 3 : 27) + ".webp",
        ),
      ],
    );
    const store = await resolve(host(slug));
    assert(store);
    await execute(store, owner, uid(), {
      action: "channels",
      revision: s.catalogue_revision,
      web: true,
      app: true,
      optIn: true,
    });
    const ctx = {
      store,
      user: owner,
      merchant: true,
      channel: "web" as const,
      guest: uid(),
    };
    const { revision } = await run(ctx, uid(), { action: "settings" });
    const common = {
      id: "test",
      enabled: true,
      name: "Staging only",
      instructions: "Simulation only",
    };
    await run(ctx, uid(), {
      action: "configure",
      revision,
      config: {
        guest: true,
        cancel: true,
        contact: "",
        terms: "No real payment",
        minutes: 60,
        delivery: [
          {
            ...common,
            pickup: false,
            free: 0,
            fee: 3000,
            towns: [],
            regions: [],
            rates: {},
          },
        ],
        payments: [
          {
            ...common,
            account: "",
            holder: "",
            qr: null,
            bank: "",
            methods: [],
            minutes: 60,
            evidence: false,
            type: "cod",
          },
        ],
      },
    });
    await register(admin, slug, name, s.id);
    await product(
      slug,
      owner,
      slug === "goldenrose" ? "Test Dress" : "Test Phone",
    );
  }
  console.log(
    "Created isolated staging accounts and applications. Credentials written to protected file.",
  );
}
async function smoke() {
  const meta = await lstat(file);
  assert(meta.isFile() && !(meta.mode & 0o077));
  const passwords = JSON.parse(await readFile(file, "utf8"));
  const ids: Record<string, string> = {};
  for (const k of names) {
    const u = await passwordUser(email(k), passwords[k]);
    assert(u);
    ids[k] = u.id;
  }
  const [admin] = await query(
    "select id from users where id=$1 and role='ADMIN'",
    [ids.operator],
  );
  assert(admin);
  if (action === "smoke") {
    for (const route of [
      e.APP_URL + "/api/health",
      e.APP_URL + "/api/ready",
      ...shops.map((slug) => "https://" + host(slug) + "/"),
    ]) {
      const r = await fetch(route, {
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      assert(r.ok);
      await r.body?.cancel();
    }
    const [app] = await query(
      "select id from mobile_applications where audience='MERCHANT' and status='ACTIVE' and platform='ANDROID'",
    );
    const r = await fetch(e.APP_URL + "/api/v1/auth/login", {
      method: "POST",
      redirect: "error",
      headers: {
        "x-application-id": app.id,
        "x-native-build": "15",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email: email("goldenrose"),
        password: passwords.goldenrose,
      }),
      signal: AbortSignal.timeout(15000),
    });
    assert(r.ok, "Merchant login failed");
    await r.body?.cancel();
  }
  const store = await resolve(host("goldenrose"));
  assert(store);
  const actor = ids.goldenrose,
    key = uid(),
    item = await product("goldenrose", actor, "Smoke " + key);
  try {
    assert.equal((await search({}, "products", [item.id]))[0]?.store, store.id);
    const [v] = await query(
      "select id,stock from shop_balance where product=$1",
      [item.id],
    );
    const buyer = { user: ids.buyer, guest: uid() };
    const call = (body: object) => market(buyer, { ...body }, uid());
    await call({ action: "add", product: item.id, variant: v.id, quantity: 1 });
    const group = { store: store.id, delivery: "test", payment: "test" };
    const customer = {
      name: "Test",
      phone: "09123456789",
      town: "Hlaing",
      region: "Yangon",
      address: "Test",
      notes: "",
    };
    const [quote] = await call({ action: "quote", customer, groups: [group] });
    const result = await call({
      action: "submit",
      customer,
      groups: [{ ...group, quote: quote.quote }],
      consent: true,
    });
    assert.equal(result.status, "success");
    const id = result.children[0].id;
    const ctx = {
      store,
      user: actor,
      guest: uid(),
      merchant: true,
      channel: "web" as const,
    };
    for (const operation of [
      "accept",
      "prepare",
      "dispatch",
      "deliver",
      "cash",
      "complete",
    ]) {
      const { revision } = await run(ctx, uid(), { action: "inspect", id });
      await run(ctx, uid(), { action: "change", operation, id, revision });
    }
    const order = await run(ctx, uid(), { action: "inspect", id });
    assert.equal(order.state, "completed");
    assert.equal(order.payment, "paid");
    await business(store, actor, uid(), {
      action: "sale",
      method: "cash",
      confirmed: true,
      lines: [{ variant: v.id, expected: 42000, quantity: 1 }],
    });
    assert.equal(
      (await query("select stock from shop_balance where id=$1", [v.id]))[0]
        .stock,
      v.stock - 2,
    );
    const r = await report(
      actor,
      host("goldenrose"),
      false,
      new URLSearchParams(),
    );
    for (const source of ["market", "pos"])
      assert(
        r.channels.some((c) => c.source === source && Number(c.orders) > 0),
      );
    console.log(
      "PASS checkout, fulfilment, payment, POS, stock and report",
      id,
    );
  } finally {
    await execute(store, actor, uid(), {
      action: "bulk",
      operation: "unpublish",
      items: await query(
        "select id,revision from shop_products where id=$1 and store_id=$2 and data->>'name'=$3",
        [item.id, store.id, "Smoke " + key],
      ),
    });
  }
  if (process.argv.includes("--artifacts")) {
    const files = await query(
      "select a.id from android_artifacts a join android_builds b on b.id=a.build where b.status='SUCCEEDED' and a.deleted is null and a.expires>now() order by b.created desc limit 2",
    );
    assert(files.length);
    for (const f of files) {
      await download(ids.operator, f.id);
      await assert.rejects(download(ids.buyer, f.id));
    }
  } else console.log("SKIP artifact downloads");
}
try {
  stagingOnly();
  assert(
    process.argv.includes("--authorize-fictional-data") &&
      ["init", "services", "smoke"].includes(action),
  );
  assert(isAbsolute(file) && !path(file).startsWith(process.cwd() + "/"));
  assert(
    ![
      "ORDER_TELEGRAM_ENABLED",
      "TELEGRAM_INGEST_ENABLED",
      "PRODUCT_IMPORTS_ENABLED",
    ].some((k) => e[k] === "true"),
  );
  if (e.S3_BUCKET) assert(process.argv.includes("--storage"));
  const [db] = await query("select current_database() name");
  assert.equal(db.name, "zaysine_staging");
  if (action === "init") await init();
  else await smoke();
} catch (err) {
  console.error(
    "Staging check failed",
    err instanceof Error ? err.name : "error",
    err instanceof Error
      ? err.stack
          ?.split("\n")
          .filter((l) => l.includes("scripts/staging.ts"))
          .slice(0, 2)
      : [],
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
