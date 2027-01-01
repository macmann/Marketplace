import { chromium, expect } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { pool, query } from "../lib/db";
import { developmentOnly } from "../lib/commerce/development";
import { hash } from "../lib/orders/service";
developmentOnly();
const root = process.env.APP_URL!;
assert.match(root, /^http:\/\/localhost:\d+$/);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--no-sandbox", "--host-resolver-rules=MAP *.localhost 127.0.0.1"],
});
const token = randomUUID(),
  owner = randomUUID();
try {
  await query(
    "insert into sessions(token_hash,user_id,expires_at,authenticated_at) select $1,id,now()+interval '20 minutes',now() from users where email='operator@wl.invalid'",
    [hash(token)],
  );
  await query(
    "insert into sessions(token_hash,user_id,expires_at,authenticated_at) select $1,id,now()+interval '20 minutes',now() from users where email='xyz@wl.invalid'",
    [hash(owner)],
  );
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(45000);
  await page.addInitScript(() => {
    const lang = new URL(location.href).searchParams.get("lang");
    if (lang) localStorage.setItem("shop-language", lang);
  });
  for (const [label, path] of Object.entries({
    home: "/",
    free: "/free",
    shop: "/shop",
    shops: "/shops",
    store: "/",
    products: "/products",
    business: "/manage/business",
    sales: "/manage/sales",
    operations: "/admin/operations",
    studio: "/admin/app-studio",
    launch: "/admin/merchants/new",
  })) {
    const url = ["store", "products"].includes(label)
      ? root.replace("localhost", "goldenrose.localhost")
      : ["business", "sales"].includes(label)
        ? root.replace("localhost", "xyz.localhost")
        : root;
    if (process.env.GALLERY_SECTION && process.env.GALLERY_SECTION !== label)
      continue;
    for (const value of ["en", "my"]) {
      await page.context().clearCookies();
      await page.context().addCookies([
        { url, name: "locale", value },
        ...(path.includes("manage") || path.includes("admin")
          ? [
              {
                url,
                name: "market_session",
                value: path.includes("manage") ? owner : token,
              },
            ]
          : []),
      ]);
      const res = await page.goto(url + path + "?lang=" + value);
      if (path.startsWith("/manage"))
        await page.locator("main:not([aria-busy]) h1").waitFor();
      if (label === "studio") await page.locator(".zs .hero h1").waitFor();
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready.then(() => true));
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        label,
      );
      console.log(
        label,
        value,
        res?.status(),
        page.url().split("?")[0],
        await page.evaluate(() => [
          (
            document.querySelector("#catalogue") || document.documentElement
          ).getAttribute("lang"),
          document.documentElement.scrollWidth,
        ]),
      );
      await page.screenshot({
        path: "docs/white-label/wl-14/gallery/" + label + "-" + value + ".jpg",
        style: "nextjs-portal{display:none!important}",
        quality: 82,
      });
      assert.equal(res?.status(), 200);
    }
  }
  await page.context().addCookies([{ url: root, name: "locale", value: "en" }]);
  const files = await query(
    "select b.id,a.kind,a.digest from android_builds b join android_artifacts a on a.build=b.id where b.status='SUCCEEDED' and b.manifest->>'slug' ~ '^(rose|nova)[a-f0-9]{7}$' and a.deleted is null order by b.created desc limit 4",
  );
  assert.equal(files.length, 4);
  for (const f of files) {
    await page.goto(root + "/admin/app-studio#builds/" + f.id);
    const button = page.getByRole("button", {
      name: "Download " + f.kind,
      exact: true,
    });
    await expect(button).toBeVisible({ timeout: 15000 });
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      button.click(),
    ]);
    assert.equal(
      createHash("sha256")
        .update(await readFile(await file.path()))
        .digest("hex"),
      f.digest,
    );
    console.log("verified", f.kind);
  }
} finally {
  await query("delete from sessions where token_hash in ($1,$2)", [
    hash(token),
    hash(owner),
  ]);
  await browser.close();
  await pool.end();
}
