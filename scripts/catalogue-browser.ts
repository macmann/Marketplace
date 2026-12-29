import { chromium } from "@playwright/test";
import sharp from "sharp";
import assert from "node:assert/strict";
import { developmentOnly } from "../lib/commerce/development";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
developmentOnly();
const dir = await mkdtemp(join(tmpdir(), "shop-test-"));
const clip = join(dir, "product.mp4");
execFileSync("ffmpeg", [
  "-v",
  "error",
  "-loop",
  "1",
  "-i",
  "public/studio/shop26.webp",
  "-t",
  "3",
  "-vf",
  "scale=640:480:force_original_aspect_ratio=decrease:force_divisible_by=2,format=yuv420p",
  "-c:v",
  "libx264",
  "-threads",
  "2",
  clip,
]);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
p.setDefaultTimeout(15000);
p.on("dialog", (d) => d.accept());
p.on("pageerror", (e) => console.error(e.message));
p.on("response", (r) => {
  if (r.status() >= 400) console.log(r.status(), r.url().split("?")[0]);
});
const wait = (n = 500) => p.waitForTimeout(n);
const shot = async (name: string) => {
  await wait();
  const dims = await p.evaluate(() => [
    document.documentElement.scrollWidth,
    innerWidth,
  ]);
  assert(dims[0] <= dims[1], name + JSON.stringify(dims));
  await sharp(await p.screenshot({ fullPage: true }))
    .webp({ quality: 84 })
    .toFile("docs/white-label/wl-08/images/" + name + ".webp");
  console.log(name);
};
const click = (s: string) =>
    p
      .locator('[data-action="' + s + '"]')
      .first()
      .click(),
  fill = (s: string, v: string) => p.locator('[name="' + s + '"]').fill(v);
const base = (s: string) => "http://" + s + ".localhost:3030";
let current = "";
async function login(s: string) {
  current = base(s);
  await p.goto(current + "/manage");
  await fill("email", "operator@wl.invalid");
  await fill("password", process.env.FIXTURE_PASSWORD!);
  await p.locator('form[action="/manage"] button').first().click();
  await p.waitForSelector('a[href="/manage/products"]');
  await p.evaluate(() => localStorage.setItem("shop-language", "en"));
  await p.goto(current + "/manage/products");
  await p.waitForSelector(".stats");
}
async function start(name: string, price: string, media: (number | string)[]) {
  await p.goto(current + "/manage/products/new");
  await p.waitForSelector("[name=name]");
  const start = performance.now();
  await p
    .locator("[name=files]")
    .setInputFiles(
      media.map((n) =>
        typeof n === "number" ? "public/studio/shop" + n + ".webp" : n,
      ),
    );
  await p
    .locator("#photos>div")
    .nth(media.length - 1)
    .waitFor();
  const upload = performance.now();
  await fill("name", name);
  await fill("price", price);
  return { start, upload };
}
async function publish() {
  await click("publish-save");
  await p.getByRole("heading", { name: "Published", exact: true }).waitFor();
}
async function axis(axis: string, values: string) {
  await fill("axis", axis);
  await fill("values", values);
  await click("expand");
}
async function open(label: string) {
  await p.locator("summary").filter({ hasText: label }).first().click();
}
try {
  const only = process.argv[2];
  if (only === "recovery") {
    await login("myabeauty");
    await p.goto(current + "/manage/products/new");
    const name = "Jasmine • Travel size";
    await fill("name", name);
    await p.reload();
    await click("recover");
    assert.equal(await p.locator("[name=name]").inputValue(), name);
    await click("save");
    await p.getByText("Draft saved", { exact: true }).waitFor();
    await p.goto(current + "/manage/products");
    await p.getByText(name, { exact: true }).first().waitFor();
    await shot("21-recovered");
    await p.goto(current + "/products");
    await p.waitForSelector(".cards a");
    assert.equal(await p.getByText(name, { exact: true }).count(), 0);
  }
  if (!only || only === "beauty") {
    await login("myabeauty");
    await shot("01-empty");
    await p.goto(current + "/manage/products/new");
    await p.waitForSelector("[name=name]");
    await shot("02-create");
    await click("lang");
    await p.getByText("ပစ္စည်းအမည်", { exact: true }).waitFor();
    await shot("03-burmese");
    await click("lang");
    await p.getByText("Product name", { exact: true }).waitFor();
    const { start: begin, upload } = await start(
      "Dew • Face serum",
      "18500",
      [38],
    );
    await publish();
    console.log(
      "Simple ms",
      Math.round(performance.now() - begin),
      "upload ms",
      Math.round(upload - begin),
    );
    await shot("04-published");
    await p.goto(current + "/manage/products");
    await p.waitForSelector(".item");
    await shot("05-mobile");
    await click("sold:0");
    await p.waitForSelector('[data-action="available:0"]');
    await shot("06-sold");
    await p.goto(current + "/products");
    await p.locator(".cards a").first().click();
    await p.waitForSelector(".large");
    await shot("07-sold-detail");
  }
  if (!only || only === "fashion") {
    await login("goldenrose");
    await p.goto(current + "/manage/collections");
    await fill("group", "Summer linen");
    await fill("summary", "Light pieces for warm days");
    await click("group-save");
    await p.waitForSelector('[data-action="group-edit:0"]');
    await shot("08-collections");
    await p.setViewportSize({ width: 1440, height: 900 });
    await start("Linen • Summer dress", "42000", [3, 2, 4]);
    await shot("09-photos");
    await open("Category &");
    await p.locator("[name=groups]").last().check();
    await open("Options &");
    await axis("Colour", "Blue, White");
    await axis("Size", "S, M");
    for (let j = 0; j < 4; j++) {
      await p.locator("[name=track" + j + "]").check();
      await fill("start" + j, String(j + 3));
    }
    await shot("10-variants");
    await publish();
    await p.getByText("View product", { exact: true }).click();
    await click("option:2");
    await shot("11-product");
    await p.goto(current + "/manage/products");
    await p.waitForSelector(".item");
    await shot("12-products");
    await p.locator(".item a").first().click();
    await p.waitForSelector("#photos img");
    await shot("13-edit");
    await p.goto(current + "/");
    await p.waitForSelector(".cards a");
    await shot("14-website");
  }
  if (!only || only === "tech") {
    await login("novatech");
    await start("Nova Phone", "490000", [27, 26, clip]);
    await shot("15-video");
    await open("Options &");
    await axis("Storage", "128 GB, 256 GB");
    for (let i = 0; i < 2; i++) {
      await p.locator("[name=track" + i + "]").check();
      await fill("start" + i, String(4 + i));
      await fill("vp" + i, String(490000 + 80000 * i));
    }
    await publish();
    await p.getByText("View product", { exact: true }).click();
    await click("option:1");
    await p.getByText("570,000 MMK").waitFor();
    await start("Nova unboxing", "299000", [clip]);
    await publish();
    await p.getByText("View product", { exact: true }).click();
    await p.locator("video").evaluate(async (v: HTMLVideoElement) => {
      v.muted = true;
      await v.play();
    });
    await shot("16-video-only");
  }
  if (!only || only === "food") {
    await login("freshmart");
    await start("Fresh oranges", "4000", [53]);
    await open("Options &");
    await axis("Pack", "500 g, 1 kg");
    for (let i = 0; i < 2; i++)
      await p.locator("[name=track" + i + "]").check();
    await fill("start0", "2");
    await fill("vp1", "7500");
    await publish();
    await p.goto(current + "/manage/inventory");
    await click("stock:0");
    await p.selectOption("[name=kind0]", "sale");
    await fill("qty0", "2");
    await fill("reason0", "Counter sale");
    await click("adjust:0");
    await p.waitForSelector('[data-action="available:0"]');
    await shot("17-empty-stock");
    await click("stock:0");
    await fill("qty0", "10");
    await fill("reason0", "Morning delivery");
    await click("history:0");
    await shot("18-inventory");
    await click("adjust:0");
    await p.waitForSelector('[data-action="sold:0"]');
    await shot("19-restock");
  }
} catch (e) {
  console.error((await p.locator("body").innerText()).slice(0, 420));
  throw e;
} finally {
  await browser.close();
  await rm(dir, { recursive: true, force: true });
}
