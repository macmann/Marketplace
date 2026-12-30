import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";
import assert from "node:assert/strict";
import { developmentOnly } from "../lib/commerce/development";
developmentOnly();
const dir = "docs/white-label/wl-10.1/images";
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--host-resolver-rules=MAP *.localhost 127.0.0.1"],
});
const p = await browser.newPage({
  viewport: { width: 390, height: 844 },
  baseURL: "http://localhost:3030",
});
p.setDefaultTimeout(15000);
const errors: string[] = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("response", (r) => {
  if (r.status() >= 400)
    errors.push(r.status() + " " + new URL(r.url()).pathname);
});
const click = async (name: string) =>
  p.getByRole("button", { name, exact: true }).first().click();
async function shot(name: string) {
  await p.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await p.waitForTimeout(500);
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    name + " overflow",
  );
  await sharp(
    await p.screenshot({
      fullPage: true,
      style: "header,.mobile-nav{position:static!important}",
    }),
  )
    .webp()
    .toFile(dir + "/" + name + ".webp");
  console.log(name);
}
import { pool, query } from "../lib/db";
import { randomBytes, randomUUID as uid } from "node:crypto";
import { execute } from "../lib/market/checkout";
import { search } from "../lib/market/search";
import { resolve } from "../lib/commerce/stores";
import { hash, run } from "../lib/orders/service";
const base = "http://localhost:3030",
  dedicated = "http://goldenrose.localhost:3030";
const token = randomBytes(32).toString("base64url"),
  guest = hash(token);
const session = uid();
async function page(path: string, name: string) {
  const response = await p.goto(path);
  assert.equal(response?.status(), 200, path);
  await p.waitForTimeout(600);
  await shot(name);
}
const reset =
  "drop trigger if exists test_partial on shop_orders;drop function if exists test_partial()";
try {
  const [{ id: user }] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  await query(
    "insert into sessions(token_hash,user_id,expires_at,authenticated_at) values($1,$2,now()+interval '10 minutes',now())",
    [hash(session), user],
  );
  await p.context().addCookies([
    { url: base, name: "market_guest", value: token },
    { url: dedicated, name: "market_session", value: session },
  ]);
  const items = await search();
  assert.equal(items.length, 3);
  for (const row of items) {
    const [v] = await query(
      "select id from shop_balance where product=$1 and active order by available desc",
      [row.id],
    );
    await execute(
      { guest },
      { action: "add", product: row.id, variant: v.id, quantity: 1 },
      uid(),
    );
  }
  await p.goto("/shop/cart");
  const rose = p.locator("article").filter({ hasText: "Golden Rose" });
  const nova = p.locator("article").filter({ hasText: "Nova" });
  await rose.locator("select").first().selectOption("d0");
  await nova.locator("select").last().selectOption("p2");
  for (const [name, value] of Object.entries({
    name: "Demo Customer",
    phone: "09123456789",
    town: "Hlaing",
    region: "Yangon",
    address: "Test street",
  }))
    await p.locator("main [name=" + name + "]").fill(value);
  await shot("cart");
  await click("Review total");
  await p.getByText("Review orders", { exact: true }).waitFor();
  await p.locator("main form input[type=checkbox]").first().check();
  await shot("review");
  await query(reset);
  await query(
    `create function test_partial() returns trigger language plpgsql as $$begin if NEW.principal='market:g:${guest}' and NEW.store_id='${items.find((i) => i.slug === "novatech")!.store}' then raise exception 'test interruption';end if;return new;end$$;create trigger test_partial before insert on shop_orders for each row execute function test_partial()`,
  );
  await click("Confirm orders");
  await p.getByText("Retry remaining shops").waitFor();
  await shot("partial");
  await query(reset);
  await click("Retry remaining shops");
  await p.getByText(/Orders placed/).waitFor();
  await shot("receipts");
  await page("/shop/orders", "history");
  await page("/", "mobile");
  await page("/shop?category=fashion", "category");
  await page("/shop?q=linen&sort=low&stock=yes", "filtered");
  await page("/shops", "directory");
  await page("/shops/goldenrose", "profile");
  await page(
    "/shop/" + items.find((i) => i.slug === "goldenrose")!.id,
    "product",
  );
  assert(await p.locator('meta[property="og:image"]').count());
  await p.context().addCookies([{ url: base, name: "locale", value: "my" }]);
  await page("/", "burmese");
  await p.context().addCookies([{ url: base, name: "locale", value: "en" }]);
  await p.setViewportSize({ width: 1366, height: 900 });
  await page("/", "home");
  await page(dedicated + "/manage/products", "published");
  await page(dedicated + "/products", "store");
  await page(dedicated + "/manage/orders", "inbox");
  const store = (await resolve("goldenrose.localhost"))!;
  const [{ id }] = await query(
    "select id from shop_orders where principal=$1 and store_id=$2",
    ["market:g:" + guest, store.id],
  );
  for (const operation of [
    "accept",
    "prepare",
    "dispatch",
    "deliver",
    "cash",
    "complete",
  ]) {
    const ctx = {
      store,
      user,
      channel: "web" as const,
      merchant: true,
      guest: uid(),
    };
    const { revision } = await run(ctx, uid(), { action: "inspect", id });
    await run(ctx, uid(), { action: "change", operation, id, revision });
  }
  await page(dedicated + "/manage/orders/" + id, "fulfilled");
  await p.goto("/shop/orders");
  await p.locator(".mz-panel").first().click();
  await p.getByText(/Orders placed/).waitFor();
  await rose.getByRole("button", { name: "Order details" }).click();
  await p.getByText("Refresh", { exact: true }).first().waitFor();
  await shot("progress");
  await page(dedicated + "/manage/insights", "merchant");
  await p
    .context()
    .addCookies([{ url: base, name: "market_session", value: session }]);
  await page("/admin/insights", "platform");
  for (const name of ["sources", "demand", "activation", "attention"])
    await p.locator("#" + name).screenshot({ path: dir + "/" + name + ".png" });
  await page("/admin/market/review", "moderation");
  await page("/admin/market/retention", "retention");
  console.log(errors);
} catch (e) {
  console.error(errors, (await p.locator("body").innerText()).slice(-400));
  throw e;
} finally {
  await query(reset);
  await query("delete from sessions where token_hash=$1", [hash(session)]);
  await pool.end();
  await browser.close();
}
