import { test, after } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { pool, query } from "../../lib/db";
import { developmentOnly } from "../../lib/commerce/development";
import { administer } from "../../lib/commerce/stores";
developmentOnly();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
after(async () => {
  await browser.close();
  await pool.end();
});
const page = await browser.newPage();
page.setDefaultTimeout(15000);
const port = process.env.STORE_TEST_PORT || "3000";
const x = "http://xyz.localhost:" + port,
  a = "http://abc.localhost:" + port;
async function login(email: string) {
  await page.locator("[name=email]").fill(email + "@wl.invalid");
  await page.locator("[name=password]").fill(process.env.FIXTURE_PASSWORD!);
  const response = page.waitForResponse((r) => r.request().method() === "POST");
  await page.locator("button").click();
  return (await response).status();
}
async function capture(name: string) {
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  if (process.env.CAPTURE)
    await page.screenshot({
      path: "docs/white-label/" + name + ".png",
      fullPage: true,
    });
}
test("marketplace, infrastructure and unknown hosts", async () => {
  assert.equal((await page.goto("http://localhost:" + port))?.status(), 200);
  for (const url of [
    x + "/admin",
    x + "/api/health",
    "http://vpn.localhost:" + port,
    "http://unknown.localhost:" + port,
  ])
    assert.equal((await page.goto(url))?.status(), 404);
});
test("desktop and mobile branding, untrusted forwarded host", async () => {
  await page.setExtraHTTPHeaders({
    "x-forwarded-host": "abc.localhost:" + port,
  });
  await page.goto(x);
  assert.equal(await page.locator("h1").innerText(), "XYZ Fashion");
  assert.ok(!(await page.content()).includes("ABC Electronics"));
  await capture("xyz");
  await page.setExtraHTTPHeaders({});
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto(a);
  assert.equal(await page.locator("h1").innerText(), "ABC Electronics");
  assert.match(await page.content(), /ဆိုင်ဖွင့်ထားသည်/);
  await capture("abc");
});
test("host-only login, denial, suspension, recovery and logout", async () => {
  await page.goto(a + "/manage");
  assert.equal(await login("xyz"), 403);
  await page.goto(x + "/manage");
  assert.equal(await login("xyz"), 303);
  await page.getByText(/OWNER/).waitFor();
  await capture("manage");
  await page.goto(a + "/manage");
  assert.match(
    await page.locator("h1").innerText(),
    /Merchant sign in|ဆိုင်အကောင့်ဝင်ရန်/,
  );
  const [actor] = await query(
    "SELECT id FROM users WHERE email='operator@wl.invalid'",
  );
  await administer(actor.id, { slug: "xyz", action: "SUSPENDED" });
  try {
    for (const path of ["", "/manage"])
      assert.equal((await page.goto(x + path))?.status(), 404);
  } finally {
    await administer(actor.id, { slug: "xyz", action: "ACTIVE" });
  }
  await page.goto(x + "/manage");
  await page.locator("button[name=logout]").click();
  await page.getByText("Merchant sign in").waitFor();
});
test("ordinary marketplace login stays on the root host", async () => {
  const root = await browser.newPage();
  try {
    await root.goto("http://localhost:" + port + "/login?method=email");
    await root
      .getByRole("textbox", { name: "Email", exact: true })
      .fill("ordinary@wl.invalid");
    await root
      .getByLabel("Password", { exact: true })
      .fill(process.env.FIXTURE_PASSWORD!);
    await root.getByRole("button", { name: /^Log in/ }).click();
    await root.waitForURL(/\/account/);
    await root.goto(x + "/manage");
    assert.equal(await root.locator("h1").innerText(), "Merchant sign in");
  } finally {
    await root.close();
  }
});
