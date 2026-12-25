import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { chromium, type Page } from "@playwright/test";
import sharp from "sharp";
import { pool, query } from "../../lib/db";
import { developmentOnly } from "../../lib/commerce/development";
developmentOnly();
const port = process.env.STORE_TEST_PORT || "3000";
const root = "http://localhost:" + port;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const suffix = randomUUID().slice(0, 8);
const sessions: string[] = [];
after(async () => {
  await browser.close();
  await query("DELETE FROM sessions WHERE token_hash=ANY($1::text[])", [
    sessions,
  ]);
  await pool.end();
});
async function signed(who: string, width: number) {
  const p = await browser.newPage({ viewport: { width, height: 900 } });
  p.setDefaultTimeout(25000);
  p.on("dialog", (d) => d.accept());
  p.on("pageerror", (err) => console.error(err.message));
  const token = randomBytes(32).toString("hex");
  const digest = createHash("sha256").update(token).digest("hex");
  sessions.push(digest);
  await query(
    "INSERT INTO sessions(token_hash,user_id,expires_at) SELECT $1,id,now()+interval '20 minutes' FROM users WHERE email=$2",
    [digest, who + "@wl.invalid"],
  );
  await p
    .context()
    .addCookies([
      { url: root, name: "market_session", value: token, httpOnly: true },
    ]);
  return p;
}
async function capture(p: Page, name: string) {
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "Overflow " + name,
  );
  if (process.env.CAPTURE)
    await p.screenshot({
      path: "docs/white-label/wl-02/" + name + ".png",
      fullPage: true,
    });
}
async function action(p: Page, name: string) {
  const b = p.locator("button[value=" + name + "]").first();
  const navigation = p.waitForEvent("load");
  await b.click();
  await navigation;
}
async function input(p: Page, key: string, value: string) {
  await p
    .locator("[name=" + key + "]")
    .first()
    .fill(value);
}
async function fill(p: Page, assisted: boolean) {
  const label = (assisted ? "xyz-" : "abc-") + suffix;
  const start = performance.now();
  await action(p, "start");
  if (assisted) await input(p, "owner", "viewer@wl.invalid");
  await input(p, "name", assisted ? "XYZ Fashion" : "ABC Electronics");
  await input(p, "category", assisted ? "Clothing" : "Electronics");
  await input(
    p,
    "description",
    assisted
      ? "Contemporary styles from Yangon"
      : "ဖုန်းနှင့် ဆက်စပ်ပစ္စည်းများ",
  );
  await input(p, "phone", "09123456789");
  await capture(p, assisted ? "assisted" : "self");
  await p.locator("[data-next]").click();
  await input(p, "label", label);
  await p.locator("[data-check]").click();
  await p.locator("[data-result]:not(:empty)").waitFor();
  await p.locator("button[value=save]").click();
  await p.locator("button[value=save]:enabled").waitFor();
  await p.reload();
  assert.equal(await p.locator("[name=label]").inputValue(), label);
  await p.locator("[data-next]").click();
  await input(p, "primary", assisted ? "#953c60" : "#16558a");
  const buffer = await sharp(
    Buffer.from(
      assisted
        ? '<svg width="300" height="300"><rect width="300" height="300" fill="#732448"/><path d="M66 70L234 230M66 230L234 70" stroke="#ffe0bd" stroke-width="36"/></svg>'
        : '<svg width="300" height="300"><rect width="300" height="300" fill="#163e39"/><path d="M56 207L147 60L245 207H194L147 133L100 207Z" fill="#efb980"/></svg>',
    ),
  )
    .png()
    .toBuffer();
  await p
    .locator("[type=file]")
    .setInputFiles({ name: "shop.png", mimeType: "image/png", buffer });
  await p.locator(".mark img").waitFor();
  if (assisted) await capture(p, "branding");
  await p.locator("[data-next]").click();
  await p.locator("[name=mall]").check();
  await capture(p, assisted ? "review" : "mobile-preview");
  await action(p, "submit");
  console.log(
    "Automated draft through submission ms",
    Math.round(performance.now() - start),
  );
  return label;
}
async function mailLink() {
  const base = "http://127.0.0.1:8025/api/v1/";
  const { messages } = await (await fetch(base + "messages")).json();
  const { Text } = await (
    await fetch(base + "message/" + messages[0].ID)
  ).json();
  const link = Text.match(
    /http:\/\/localhost:\d+\/open-store\?join=[a-f0-9-]+#[\w-]+/,
  )?.[0];
  if (!link || !link.startsWith(root + "/"))
    throw Error("Missing local invitation");
  return link as string;
}
async function login(p: Page, label: string, who: string) {
  const host = "http://" + label + ".localhost:" + port;
  await p.goto(host);
  await p.locator(".mark img").waitFor();
  await capture(p, "published-" + who);
  await p.goto(host + "/manage");
  await input(p, "email", who + "@wl.invalid");
  await input(p, "password", process.env.FIXTURE_PASSWORD!);
  await p.locator("button").click();
  await p.locator("[name=logout]").waitFor();
  await capture(p, "manage-" + who);
  return host;
}
test("assisted preview, ownership claim, review, publication, team and switch", async () => {
  const admin = await signed("operator", 1200),
    owner = await signed("viewer", 390);
  await admin.goto(root + "/admin/merchants");
  const label = await fill(admin, true);
  await action(admin, "invite");
  const claim = await mailLink();
  await owner.goto(claim);
  await capture(owner, "invitation");
  await owner.locator("[name=confirm]").check();
  await action(owner, "accept");
  await admin.reload();
  await action(admin, "UNDER_REVIEW");
  await capture(admin, "application-review");
  await action(admin, "APPROVED");
  await action(admin, "publish");
  const host = await login(owner, label, "viewer");
  await owner.goto(host + "/manage?tab=team");
  await input(owner, "email", "staff@wl.invalid");
  await action(owner, "invite");
  await capture(owner, "team");
  const staff = await signed("staff", 375);
  await staff.goto(await mailLink());
  await staff.locator("[name=confirm]").check();
  await action(staff, "accept");
  await staff.locator('a[href*="xyz.localhost"]').waitFor();
  await staff.locator('a[href*="' + label + '"]').waitFor();
  await owner.goto(host + "/manage?tab=appearance");
  await input(owner, "primary", "#a73a63");
  await action(owner, "update");
  assert.equal(await owner.locator("[name=primary]").inputValue(), "#a73a63");
  await admin.goto(root + "/admin/merchants");
  await capture(admin, "queue");
  await admin.goto(root + "/admin/merchants?stores=1&q=" + label);
  await admin.getByText("XYZ Fashion", { exact: true }).click();
  await action(admin, "SUSPENDED");
  // Wait for the updated controls before testing the public host independently.
  await admin.locator("button[value=ACTIVE]").first().waitFor();
  const storefront = await browser.newPage();
  try {
    assert.equal((await storefront.goto(host))?.status(), 404);
    await action(admin, "ACTIVE");
    await admin.locator("button[value=SUSPENDED]").first().waitFor();
    assert.equal((await storefront.goto(host))?.status(), 200);
  } finally {
    await storefront.close();
  }
});
test("self onboarding in Burmese, feedback, correction and activation", async () => {
  const merchant = await signed("ordinary", 375),
    admin = await signed("operator", 1200);
  await merchant.goto(root + "/open-store?lang=my");
  const label = await fill(merchant, false);
  const id = new URL(merchant.url()).searchParams.get("id");
  await admin.goto(root + "/admin/merchants?id=" + id);
  await action(admin, "UNDER_REVIEW");
  await input(admin, "feedback", "Check category");
  await input(admin, "note", "private note example");
  await action(admin, "CHANGES_REQUESTED");
  await merchant.reload();
  assert.ok(!(await merchant.content()).includes("private note example"));
  await merchant.locator("[data-step='1']").click();
  await input(merchant, "category", "Phones");
  await merchant.locator("[data-step='4']").click();
  await action(merchant, "submit");
  await admin.reload();
  await action(admin, "UNDER_REVIEW");
  await action(admin, "APPROVED");
  await action(admin, "publish");
  await login(merchant, label, "ordinary");
});
test("draft errors keep the form editable and retry persists the correction", async () => {
  const p = await signed("operator", 375);
  await p.goto(root + "/admin/merchants");
  await action(p, "start");
  await p.route("**/admin/merchants?*", (r) => r.abort(), { times: 1 });
  await input(p, "name", "Retry shop");
  await p.getByText(/Not saved/).waitFor();
  assert.equal(await p.locator("[name=name]").inputValue(), "Retry shop");
  await p.locator("button[value=save]").click();
  await p.getByText("Saved", { exact: true }).waitFor();
  await p.reload();
  assert.equal(await p.locator("[name=name]").inputValue(), "Retry shop");
  await p.locator("[data-step='4']").click();
  await p.locator("[value=submit]").click();
  await p.locator("[data-wizard] [role=alert]").waitFor();
  assert.equal(await p.locator("[name=name]").inputValue(), "Retry shop");
  await action(p, "WITHDRAWN");
});
