import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";
import assert from "node:assert/strict";
import { developmentOnly } from "../lib/commerce/development";
developmentOnly();
const dir = "docs/white-label/wl-10/images";
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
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
try {
  await p.goto("/");
  await p.locator(".mz-card").first().waitFor();
  await shot("home");
  await p.goto("/shops");
  await shot("directory");
  await p.locator(".mz-brand").first().click();
  await p.waitForTimeout(600);
  await click("♡ Save");
  await p.getByText("♥ Saved").first().waitFor();
  await shot("profile");
  for (const [i, q] of ["dress", "Nova"].entries()) {
    await p.goto("/shop?q=" + q);
    await p.locator(".mz-card").first().click();
    await p.waitForTimeout(700);
    if (!i) {
      await click("♡ Save");
      await p.getByText("♥ Saved").first().waitFor();
      await shot("product");
    }
    await click("Add to cart");
    await p.waitForURL("**/shop/cart");
    await p.locator(".mz-panel").first().waitFor();
  }
  await p.goto("/shop/saved");
  await shot("saved");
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
  await click("Confirm orders");
  await p.getByText(/Orders placed/).waitFor();
  await shot("receipts");
  await nova.getByRole("button", { name: "Order details" }).click();
  await p.getByText("Refresh", { exact: true }).first().waitFor();
  await shot("detail");
  await p
    .locator("main input[type=file]")
    .setInputFiles("scripts/order-demo.png");
  await p
    .getByText(/submitted/)
    .first()
    .waitFor();
  await shot("evidence");
  await p.goto("/shop/orders");
  await p.locator(".mz-panel").first().click();
  await p.getByText(/Orders placed/).waitFor();
  await p
    .context()
    .addCookies([
      { url: "http://localhost:3030", name: "locale", value: "my" },
    ]);
  await p.goto("/shop?q=" + encodeURIComponent("အင်္ကျီ"));
  await shot("burmese");
  await p.setViewportSize({ width: 1366, height: 880 });
  await p.goto("/");
  await shot("desktop");
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(
    errors,
    await p
      .locator("main")
      .innerText()
      .then((s) => s.slice(-660)),
  );
  throw e;
} finally {
  await browser.close();
}
