import { chromium } from "@playwright/test";
import { randomUUID as uid } from "node:crypto";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";
import assert from "node:assert/strict";
import { pool, query } from "../lib/db";
import { developmentOnly } from "../lib/commerce/development";
import { hash } from "../lib/orders/service";
developmentOnly();
const dir = "docs/white-label/wl-11/images";
await mkdir(dir, { recursive: true });
const token = uid(),
  baseURL = "http://xyz.localhost:" + process.env.PORT;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--host-resolver-rules=MAP *.localhost 127.0.0.1"],
});
const p = await browser.newPage({
  baseURL,
  viewport: { width: 390, height: 844 },
});
p.setDefaultTimeout(7500);
const errors: string[] = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("response", (r) => {
  if (r.status() >= 400) errors.push(r.status() + " " + r.url().split("?")[0]);
});
const field = (key: string) => p.locator('[name="' + key + '"]');
const click = (a: string) =>
  p
    .locator('[data-a="' + a + '"]')
    .first()
    .click();
async function shot(name: string) {
  await p.waitForTimeout(360);
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    name + " overflow",
  );
  await sharp(
    await p.screenshot({
      fullPage: true,
      style:
        ".sticky{position:static!important;max-height:none!important}.jump{display:none!important}",
    }),
  )
    .webp()
    .toFile(dir + "/" + name + ".webp");
  console.log(name);
}
const go = async (page: string) => {
  assert.equal((await p.goto("/manage/" + page))?.status(), 200);
  await p.locator("main:not([aria-busy])").waitFor();
};
try {
  await query(
    "insert into sessions(token_hash,user_id,expires_at,authenticated_at) select $1,id,now()+interval '20 minutes',now() from users where email='xyz@wl.invalid'",
    [hash(token)],
  );
  await p
    .context()
    .addCookies([{ url: baseURL, name: "market_session", value: token }]);
  await go("business");
  await shot("dashboard");
  await go("cash");
  await shot("cash");
  await go("sales");
  await shot("sale");
  await field("q").fill("KM");
  await p.locator(".product").nth(1).waitFor({ state: "detached" });
  await shot("search");
  await field("q").fill("");
  await p.locator(".product").nth(1).waitFor();
  await shot("variants");
  await click("add:0");
  await click("plus:0");
  await click("manual");
  await field("item").fill("Cotton tote");
  await field("price").fill("8000");
  await shot("manual");
  await click("manualSave");
  await shot("mixed");
  await click("remove:1");
  await field("paid").check();
  await field("tender").fill("100000");
  assert((await p.locator("#balance").innerText()).includes("30,000"));
  await shot("change");
  // Commit on the server and drop the response before the browser sees it.
  let committed = "";
  await p.route("**/api/v1/business", async (route) => {
    if (
      route.request().method() !== "POST" ||
      route.request().postDataJSON().action !== "sale"
    )
      return route.continue();
    const result = await route.fetch();
    assert(result.ok());
    committed = (await result.json()).data.id;
    await route.abort();
  });
  const failed = p.waitForEvent(
    "requestfailed",
    (req) => req.method() === "POST" && req.postDataJSON().action === "sale",
  );
  await click("commit");
  await failed;
  await p.unroute("**/api/v1/business");
  await p.reload();
  await p.locator(".ticket").waitFor();
  assert.equal(new URL(p.url()).searchParams.get("id"), committed);
  await p.locator(".ticket").waitFor();
  await shot("receipt");
  await click("privateLog");
  await p.locator("dialog[open]").waitFor();
  await p.keyboard.press("Escape");
  await click("return");
  await shot("return");
  await field("exchange").check();
  await field("replaceItem").selectOption("1");
  await field("refund").fill("35000");
  await field("reason").fill("Change size");
  await shot("exchange");
  await go("new-order");
  await click("add:0");
  await field("name").fill("May Demo");
  await field("phone").fill("09123456789");
  await field("town").fill("Hlaing");
  await field("address").fill("Test street");
  await field("fee").fill("2500");
  await shot("facebook");
  await click("keep");
  await p.getByText("Draft saved", { exact: true }).waitFor();
  await p.reload();
  await p.locator("main:not([aria-busy])").waitFor();
  assert.equal(await field("name").inputValue(), "May Demo");
  await p.context().setOffline(true);
  await p.locator("#network:not(:empty)").waitFor();
  await shot("offline");
  await p.context().setOffline(false);
  await field("source").selectOption("TikTok");
  await field("method").selectOption("KBZPay");
  await field("paid").check();
  await shot("tiktok");
  await click("commit");
  await p.locator(".ticket").waitFor();
  await go("customers");
  await shot("customers");
  await click("customer:0");
  await shot("history");
  await go("expenses");
  await click("addExpense");
  await field("amount").fill("30000");
  await field("category").fill("Packaging");
  await shot("expense");
  await go("reports");
  await shot("report");
  await go("staff");
  await shot("staff");
  await go("business");
  await click("lang");
  await p.locator("html[lang=my] main:not([aria-busy])").waitFor();
  await shot("burmese");
  await click("lang");
  await p.locator("html[lang=en] main:not([aria-busy])").waitFor();
  await p.setViewportSize({ width: 1366, height: 900 });
  await go("business");
  await shot("desktop");
  await go("sales");
  await shot("counter");
  const start = performance.now();
  await click("add:0");
  await field("paid").check();
  await click("commit");
  await p.locator(".ticket").waitFor();
  console.log(
    "Three interactions from loaded quick sale through receipt, ms",
    performance.now() - start,
  );
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(
    errors,
    await p
      .locator("body")
      .innerText()
      .then((s) => s.slice(-400)),
  );
  throw e;
} finally {
  await query("delete from sessions where token_hash=$1", [hash(token)]);
  await browser.close();
  await pool.end();
}
