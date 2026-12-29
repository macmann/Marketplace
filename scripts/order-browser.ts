import { chromium } from "@playwright/test";
import { developmentOnly } from "../lib/commerce/development";
import { query, pool } from "../lib/db";
import sharp from "sharp";
import assert from "node:assert/strict";
developmentOnly();
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
p.setDefaultTimeout(7500);
p.on("dialog", (d) => d.accept());
p.on("pageerror", (e) => console.log(e.message));
p.on("response", async (r) => {
  if (r.status() >= 400) console.log(r.status(), new URL(r.url()).pathname);
});
const click = (s: string) =>
  p
    .locator('[data-act="' + s + '"]')
    .first()
    .click();
const input = (s: string) => p.locator('[name="' + s + '"]');
async function shot(name: string) {
  await p.waitForTimeout(360);
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    name,
  );
  await sharp(await p.screenshot({ fullPage: true }))
    .webp()
    .toFile("docs/white-label/wl-09/images/" + name + ".webp");
  console.log(name);
}
try {
  const host = "http://goldenrose.localhost:3030";
  await p.addInitScript(() => {
    if (!localStorage.getItem("shop-language"))
      localStorage.setItem("shop-language", "en");
  });
  const [product] = await query(
    "select slug from shop_products where data->>'name'='Linen • Summer dress' and status='published'",
  );
  async function start(buy = false) {
    await p.goto(host + "/products/" + product.slug);
    await p.locator('[data-action="option:3"]').click();
    await p.locator('[data-action^="add:"]').waitFor();
    if (!buy) await shot("01-product");
    await p.locator('[data-action^="' + (buy ? "buy" : "add") + ':"]').click();
    if (!buy) {
      await click("plus:0");
      await p.waitForTimeout(200);
      await shot("02-cart");
      await click("checkout");
    }
    await input("name").fill("May Demo");
    await input("phone").fill("09 123 456 789");
    await input("region").fill("Yangon");
    await input("town").fill("Hlaing");
    await input("address").fill("Example Street 8");
    if (buy) await input("payment").selectOption("p2");
    await shot(buy ? "06-buy" : "03-guest");
    await click("review");
    await input("consent").check();
    await shot(buy ? "07-transfer" : "04-review");
    await click("submit");
    await p.locator('[data-act="reorder"]').waitFor();
    await shot(buy ? "08-qr" : "05-confirm");
  }
  await start();
  await start(true);
  await input("proof").setInputFiles("scripts/order-receipt.png");
  await input("note").fill("Demo receipt 001");
  await click("op:submitEvidence");
  await p.getByText("Evidence uploaded", { exact: true }).waitFor();
  await shot("09-evidence");
  await click("list");
  await p.locator('[data-act^="detail:"]').first().waitFor();
  await shot("10-history");
  await click("cart");
  await p.locator("details:has([name=emailLogin]) summary").click();
  await input("emailLogin").fill("operator@wl.invalid");
  await input("password").fill(process.env.FIXTURE_PASSWORD!);
  await click("login");
  await p.waitForTimeout(1200);
  await p.goto(host + "/manage/orders");
  await p.locator('[data-act^="detail:"]').first().waitFor();
  await shot("11-inbox");
  await p.locator('[data-act^="detail:"]').first().click();
  await p.locator('[data-act="op:approve"]').waitFor();
  await shot("12-verify");
  await click("op:approve");
  await p.locator('[data-act="op:approve"]').waitFor({ state: "detached" });
  await click("op:accept");
  await click("op:prepare");
  await p.locator('[data-act="op:dispatch"]').waitFor();
  await shot("13-fulfil");
  await click("settings");
  await input("guest").waitFor();
  await shot("14-alerts");
  await p.locator("details details summary").first().click();
  await shot("15-delivery");
  await p.locator("details details summary").first().click();
  await p.locator("details details summary").last().click();
  await shot("16-payments");
  await p.goto(host + "/cart");
  await p.locator('[data-act="cart"]').waitFor();
  await p.evaluate(() => localStorage.setItem("shop-language", "my"));
  await p.goto(host + "/products/" + product.slug);
  await p.locator('[data-action="option:3"]').click();
  await p.locator('[data-action^="buy:"]').click();
  await input("name").waitFor();
  await shot("17-auth-my");
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(0, 320));
  throw e;
} finally {
  await browser.close();
  await pool.end();
}
