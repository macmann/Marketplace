import { chromium } from "@playwright/test";
import { randomBytes, createHash, randomUUID } from "node:crypto";
import { developmentOnly } from "../lib/commerce/development";
import { query, pool } from "../lib/db";
import { processOne, maintain } from "../lib/imports/worker";
import { configure } from "../lib/imports/settings";
import { mock } from "../lib/imports/provider";
import sharp from "sharp";
import assert from "node:assert/strict";
developmentOnly();
const [{ id }] = await query(
  "select id from users where email='operator@wl.invalid'",
);
await configure(
  id,
  {
    enabled: true,
    telegram: true,
    audio: true,
    quota: 10000,
    daily: 1e8,
    monthly: 1e9,
  },
  { hook: randomUUID() },
);
await maintain();
const token = randomBytes(32).toString("hex"),
  digest = createHash("sha256").update(token).digest("hex");
await query(
  "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '20 minutes')",
  [digest, id],
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
const root = "http://localhost:3030",
  host = "http://goldenrose.localhost:3030",
  url = host + "/manage/imports";
await p
  .context()
  .addCookies(
    [root, host].map((url) => ({ url, name: "market_session", value: token })),
  );
p.setDefaultTimeout(12000);
p.on("pageerror", (e) => console.log(e.message.slice(0, 100)));
p.on("response", (r) => {
  if (r.status() >= 400) console.log(r.status(), new URL(r.url()).pathname);
});
p.on("dialog", (d) => d.accept());
const shot = async (name: string) => {
  await p.waitForTimeout(300);
  const [w, x] = await p.evaluate(() => [
    innerWidth,
    document.documentElement.scrollWidth,
  ]);
  assert(x <= w, name + " " + x);
  await sharp(await p.screenshot({ fullPage: true }))
    .webp({ quality: 86 })
    .toFile("docs/white-label/wl-08.1/images/" + name + ".webp");
  console.log(name);
};
const click = (s: string) =>
  p
    .locator('[data-do="' + s + '"]')
    .first()
    .click();
async function home() {
  await p.goto(url);
  await p.waitForSelector("#caption");
}
async function submit(
  caption: string,
  files: number[],
  title: string,
  fail = false,
) {
  await home();
  await p.locator("#caption").fill(caption);
  if (files.length) {
    await p
      .locator("#upload")
      .setInputFiles(files.map((n) => "public/studio/shop" + n + ".webp"));
    await p
      .locator("#assets img")
      .nth(files.length - 1)
      .waitFor();
  }
  await p.locator("#consent").check();
  if (title === "03-review") await shot("01-input");
  await click("submit");
  await p.waitForURL(/imports\?id=/);
  await p.waitForSelector("h1");
  if (title === "03-review" && (await p.locator("progress").count()))
    await shot("02-processing");
  await processOne(
    fail
      ? {
          ...mock,
          async extract() {
            throw Error("timeout");
          },
        }
      : undefined,
  );
  await p.reload();
  await p.waitForSelector("h1");
  await shot(title);
}
try {
  await home();
  await p.evaluate(() => localStorage.setItem("shop-language", "en"));
  await home();
  const batch = randomUUID().slice(-5);
  await shot("00-start");
  await submit(
    "Korea Design အသစ်လေးပါ\n၃၅၀၀၀ ကျပ်\nBlack White Pink S M L XL\n#" + batch,
    [2, 3],
    "03-review",
  );
  await click("draft:0");
  await p.waitForSelector("[name=name]");
  await shot("04-editor");
  await submit(
    "Korea Design အသစ်လေးပါ\n၃၅၀၀၀ ကျပ်\nBlack White Pink S M L XL\n#" + batch,
    [2, 3],
    "05-duplicate",
  );
  await submit("Spring blouse\n23,000 Ks / 26,000 Ks", [4], "06-conflict");
  await submit("Sunrise tote", [6], "07-missing");
  await submit(
    "Silk dress 45k\nBlue wrap 35k\nPink summer 28k",
    [2, 3, 4],
    "08-multiple",
  );
  await submit(
    "Linen scarf " + Date.now() + "\n16000 MMK",
    [2],
    "09-failure",
    true,
  );
  await click("manual");
  await p.waitForSelector("#item0");
  await shot("10-manual");
  await submit(
    "Sunday cotton " + batch + "\n၃၅၀၀၀ ကျပ်",
    [4],
    "14-check-price",
  );
  await click("draft:0");
  await p.waitForSelector("[name=availability]");
  assert.equal(await p.inputValue("[name=availability]"), "sold");
  await p.selectOption("[name=availability]", "available");
  await p.locator('[data-action="publish-save"]').click();
  await p.getByText("View product", { exact: true }).click();
  await p.getByText("Sunday cotton " + batch, { exact: true }).waitFor();
  await shot("15-published");
  await home();
  await click("lang");
  await p.waitForSelector("#caption");
  await p
    .locator("#caption")
    .fill("နွေရာသီဝတ်စုံ\nအရင်ဈေး ၅၀၀၀၀ အခု ၃၅၀၀၀ ကျပ်");
  await shot("11-burmese");
  await p.setViewportSize({ width: 1320, height: 940 });
  await p.goto(root + "/admin/imports");
  await p.waitForSelector("input[name=text]");
  await shot("12-admin");
  await p.locator("button[value=sample]").click();
  await p.waitForURL(/status=sample-ok/);
  await p
    .locator("section")
    .filter({ hasText: "Usage this month" })
    .first()
    .screenshot({ path: "/tmp/usage81.png" });
  await sharp("/tmp/usage81.png")
    .webp()
    .toFile("docs/white-label/wl-08.1/images/17-usage.webp");

  await sharp(
    await p
      .locator("form")
      .filter({ has: p.locator("input[name=text]") })
      .screenshot(),
  )
    .webp()
    .toFile("docs/white-label/wl-08.1/images/16-settings.webp");
  for (const [name, where] of [
    ["telegram", "source='telegram'"],
    ["video", "exists(select from shop_media where video and id=any(j.media))"],
  ]) {
    const [job] = await query(
      "SELECT j.id FROM product_imports j JOIN stores s ON s.id=j.store_id WHERE slug='goldenrose' AND j.actor=$1 AND " +
        where +
        " AND j.suggestions IS NOT NULL ORDER BY j.created DESC LIMIT 1",
      [id],
    );
    if (job) {
      await p.setViewportSize({ width: 375, height: 840 });
      await p.goto(url + "?id=" + job.id);
      await p.waitForSelector("h1");
      await shot("13-" + name);
    }
  }
} finally {
  await browser.close();
  await query("delete from sessions where token_hash=$1", [digest]);
  await pool.end();
}
