import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { developmentOnly } from "../lib/commerce/development";
import { randomUUID } from "node:crypto";
developmentOnly();
const origin = process.env.APP_URL!;
assert.match(origin, /^http:\/\/localhost:\d+$/);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const shot = async (name: string) => {
    await page.waitForTimeout(600);
    await page.screenshot({
      path: "docs/white-label/wl-13/gallery/" + name + ".jpg",
      fullPage: true,
      quality: 78,
    });
    console.log(name);
  };
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const step = (n: number) =>
    page
      .locator(".steps button")
      .nth(n - 1)
      .click();
  const waitSave = () =>
    page
      .getByRole("status")
      .filter({ hasText: /^Saved$/ })
      .waitFor();
  const time = async (name: string, fn: () => Promise<unknown>) => {
    let start = performance.now();
    await fn();
    console.log(name, Math.round(performance.now() - start), "ms");
  };
  await page.goto(origin + "/login?method=email");
  await page.fill("[name=email]", "operator@wl.invalid");
  await page.fill("[name=password]", process.env.FIXTURE_PASSWORD!);
  await page.locator("form:has([name=email]) button").last().click();
  await page.waitForURL(origin + "/account");
  for (const path of ["operations", "merchants/new", "imports"]) {
    await page.goto(origin + "/admin/" + path);
    await shot(path.replace("/", "-"));
    if (path === "operations") {
      await page
        .getByText("Test private storage", { exact: false })
        .first()
        .click({ timeout: 5000 });
      await page.waitForURL(/result=ok/, { timeout: 10000 });
      await shot("storage");
      const download = await page.request.get(
        origin +
          (await page
            .locator('a[href*="/operations/release?"]')
            .getAttribute("href")),
      );
      assert(download.ok());
      const report = await download.json();
      assert.equal(report.releaseReady, false);
      assert(report.review.length >= 9);
      await page.setViewportSize({ width: 390, height: 844 });
      await shot("mobile");
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        390,
      );
      await page.setViewportSize({ width: 1440, height: 900 });
    }
    if (path === "merchants/new") {
      await page.locator("[value=start]").click();
      await page.waitForURL(/id=/);
      await shot("business");
      await click("2. Address");
      await shot("address");
    }
  }
  for (const name of ["RUNNING", "FAILED", "SUCCEEDED", "CANCELLED"]) {
    await page.goto(origin + "/admin/operations");
    const link = page.getByRole("link").filter({ hasText: name }).first();
    if (await link.count()) {
      await link.click();
      await page.locator(".top").waitFor();
      await shot(name.toLowerCase());
    }
  }
  await time("Overview", async () => {
    await page.goto(origin + "/admin/app-studio");
    await page.locator(".hero").waitFor();
  });
  if ((await page.locator(".top button").innerText()) === "English")
    await click("English");
  await time("Directory", async () => {
    await click("Applications");
    await page.locator("[type=search]").waitFor();
  });
  await click("Sales demos");
  const name = "ရွှေသဇင် ဖက်ရှင် Studio check " + randomUUID().slice(0, 6);
  await page.getByPlaceholder("Shop name").fill(name);
  await click("Quick Demo");
  await step(3);
  const bytes = await sharp({
    create: { width: 180, height: 180, channels: 3, background: "#95395a" },
  })
    .png()
    .toBuffer();
  await page
    .getByLabel("Master logo", { exact: true })
    .setInputFiles({ name: "brand.png", mimeType: "image/png", buffer: bytes });
  await page.locator(".quality").waitFor();
  await click("Zoom in");
  await page.locator(".crop-area").press("ArrowRight");
  await page.getByRole("slider", { name: "Safe padding" }).press("ArrowRight");
  await click("မြန်မာ");
  await page
    .getByLabel("မူရင်းလိုဂို", { exact: true })
    .waitFor({ state: "attached" });
  assert.equal(await page.getByLabel("ချဲ့ရန်", { exact: true }).count(), 1);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await click("English");
  await click("Generate branding");
  await shot("logo");
  await page.locator(".masks img").first().waitFor();
  await waitSave();
  await page.reload();
  await page.locator(".masks img").first().waitFor();
  assert.equal(
    await page.getByRole("slider", { name: "Safe padding" }).inputValue(),
    "7",
  );
  const custom = await sharp({
    create: { width: 350, height: 350, channels: 3, background: "#156545" },
  })
    .png()
    .toBuffer();
  await page
    .getByLabel("Custom launcher", { exact: true })
    .setInputFiles({ name: "icon.png", mimeType: "image/png", buffer: custom });
  await page.getByRole("button", { name: "Inherit", exact: true }).waitFor();
  await waitSave();
  const icon = page.locator(".masks img").first();
  await icon.waitFor();
  const customURL = await icon.getAttribute("src");
  assert(customURL);
  await page
    .getByLabel("Master logo", { exact: true })
    .setInputFiles({ name: "new.png", mimeType: "image/png", buffer: bytes });
  await page
    .getByText("Generate branding to save crop", { exact: true })
    .waitFor();
  await click("Generate branding");
  await waitSave();
  await expect(icon).toHaveAttribute("src", customURL);
  await click("Inherit");
  await page
    .getByRole("button", { name: "Inherit", exact: true })
    .waitFor({ state: "detached" });
  await waitSave();
  await expect(icon).toHaveAttribute("src", /^blob:/);
  await expect(icon).not.toHaveAttribute("src", customURL);
  await step(4);
  await shot("templates");
  for (const v of ["Catalog", "Market", "Boutique", "Luxe"]) {
    await time(v, async () => {
      await page.getByAltText(v).click();
      await page.locator(".zs-phone." + v.toLowerCase()).waitFor();
    });
  }
  await step(5);
  await waitSave();
  const saved = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/admin/studio") &&
      r.request().postDataJSON()?.action === "save",
  );
  await time("Colour", async () => {
    await click("#725136");
    await page.locator('.zs-phone[style*="725136"]').waitFor();
  });
  await time("Autosave including debounce", async () =>
    assert.equal((await saved).status(), 200),
  );
  await click("Move up Products");
  await click("Undo");
  await click("Redo");
  await step(6);
  await click("Burmese preview");
  await page.locator(".zs-phone[lang=my]").waitFor();
  await click("English preview");
  await shot("preview");
  await waitSave();
  await page.reload();
  await page.locator(".zs-phone.luxe").waitFor();
  assert.equal(await page.locator(".zs-phone-title b").innerText(), name);
  await step(7);
  await click("Create private link");
  const link = await page.locator("fieldset input[readonly]").inputValue();
  const guest = await browser.newPage();
  await guest.goto(link);
  await guest.locator(".zs-phone").waitFor();
  assert.equal(await guest.locator(".zs form,.zs fieldset").count(), 0);
  await click("Revoke");
  await page.locator("fieldset input[readonly]").waitFor({ state: "detached" });
  await guest.reload();
  await guest.getByText(/no longer available/).waitFor();
  page.once("dialog", (dialog) => dialog.accept());
  await click("Archive");
  await page.waitForURL("**#demos");
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Overview");
  await page.locator(".hero").waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  console.log("Studio browser journey passed");
} finally {
  await browser.close();
}
