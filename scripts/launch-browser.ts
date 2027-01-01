import { chromium, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { developmentOnly } from "../lib/commerce/development";
import { query, pool } from "../lib/db";
import { resolve } from "../lib/commerce/stores";
import assert from "node:assert/strict";
developmentOnly();
const root = process.env.APP_URL!;
assert.match(root, /^http:\/\/localhost:\d+$/);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--no-sandbox"],
});
async function login(email: string) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 930 } });
  p.setDefaultTimeout(45000);
  p.on("dialog", (dialog) => dialog.accept());
  await p.goto(root + "/login?method=email");
  await p.fill("[name=email]", email);
  await p.fill("[name=password]", process.env.FIXTURE_PASSWORD!);
  await p.locator("form:has([name=email]) button").last().click();
  await p.waitForURL(root + "/account");
  return p;
}
try {
  const admin = await login("operator@wl.invalid");
  for (const [prefix, name, email, color, category] of [
    ["rose", "Golden Rose Fashion", "xyz@wl.invalid", "#96385b", "Fashion"],
    ["nova", "Nova Tech", "abc@wl.invalid", "#164e89", "Electronics"],
  ]) {
    const slug = prefix + randomUUID().slice(0, 7);
    const shot = async (label: string) => {
      await admin.waitForTimeout(500);
      await admin.screenshot({
        path: "docs/white-label/wl-14/gallery/" + prefix + "-" + label + ".jpg",
        fullPage: true,
        quality: 78,
      });
    };
    const press = async (value: string) => {
      console.log(prefix, value);
      await admin.locator('button[value="' + value + '"]').click();
    };
    await admin.goto(root + "/admin/merchants/new");
    await press("start");
    await admin.waitForURL(/id=/);
    const url = admin.url();
    for (const [field, value] of Object.entries({
      name,
      category,
      owner: email,
    }))
      await admin.fill('[name="' + field + '"]', value);
    await admin.click("[data-step='2']");
    await admin.fill("[name=label]", slug);
    await admin.click("[data-check]");
    await expect(admin.locator("[data-result]")).toContainText(/^available$/i);
    await admin.click("[data-step='3']");
    const buffer = await sharp(
      Buffer.from(
        `<svg width="320" height="320"><rect width="320" height="320" fill="${color}"/><path fill="white" d="${prefix === "rose" ? "M160 285 Q25 200 30 55 L105 85 160 20 215 85 290 55 Q295 200 160 285" : "M170 25 L265 25 185 135 260 135 70 305 130 175 65 175Z"}"/></svg>`,
      ),
    )
      .png()
      .toBuffer();
    await admin
      .locator("[name=logo]")
      .setInputFiles({ name: "mark.png", mimeType: "image/png", buffer });
    await admin.fill("[name=primary]", color);
    await admin.click("[data-step='4']");
    await expect(admin.locator("[data-wizard] [role=status]")).toHaveText(
      "Saved",
    );
    await shot("review");
    await press("submit");
    await press("invite");
    await admin.waitForSelector("[name=inviteId]", { state: "attached" });
    const owner = await login(email);
    const mail = "http://127.0.0.1:8028/api/v1/";
    const list = await (await fetch(mail + "messages")).json();
    const msg = await (
      await fetch(
        mail +
          "message/" +
          list.messages.find(
            (x: { To: { Address: string }[] }) => x.To[0].Address === email,
          ).ID,
      )
    ).json();
    const join = msg.Text.match(/\/open-store\?join=[\w-]+#[\w-]+/)[0];
    await owner.goto(root + join);
    await owner.check("[name=confirm]");
    await owner.click("[value=accept]");
    await owner.waitForURL(/joined=1/);
    await admin.goto(url);
    await press("UNDER_REVIEW");
    await press("APPROVED");
    await press("publish");
    await admin.waitForSelector("[value=studio]");
    const store = await resolve(slug + ".localhost");
    assert(store);
    const [row] = await query(
      "select s.catalogue_opt_in,s.logo is not null branded,u.email from stores s join store_memberships m on m.store_id=s.id join users u on u.id=m.user_id where s.id=$1 and m.role='OWNER'",
      [store.id],
    );
    assert.equal(row.email, email);
    assert(row.branded);
    assert.equal(row.catalogue_opt_in, null);
    await shot("activated");
    await press("studio");
    await admin.waitForURL(/#edit\//);
    await admin.locator(".steps").waitFor();
    await shot("editor");
    await admin.locator(".steps button").nth(3).click();
    const template = prefix === "rose" ? "Boutique" : "Catalog";
    await admin.getByAltText(template).click();
    await admin.locator(".zs-phone." + template.toLowerCase()).waitFor();
    await shot("template");
    await admin.locator(".steps button").last().click();
    const build = admin.getByRole("button", {
      name: "Publish & build",
      exact: true,
    });
    await build.waitFor();
    await shot("plan");
    if (process.argv.includes("--queue")) {
      assert.equal(process.env.BUILD_PROVIDER ?? "local", "local");
      await build.click();
      await admin.waitForURL(/#builds\//);
      const [job] = await query(
        "select manifest,status from android_builds where id=$1",
        [admin.url().split("/").pop()],
      );
      assert.equal(job.status, "QUEUED");
      assert.equal(job.manifest.storeId, store.id);
      assert.deepEqual(job.manifest.outputs, ["APK", "AAB"]);
      console.log(prefix, "queued");
    }
    await owner.close();
  }
} finally {
  await browser.close();
  await pool.end();
}
