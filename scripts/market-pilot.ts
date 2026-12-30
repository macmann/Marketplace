import { mkdir } from "node:fs/promises";
import { developmentOnly } from "../lib/commerce/development";
import { administer, resolve } from "../lib/commerce/stores";
import { execute } from "../lib/catalogue/service";
import { upload } from "../lib/catalogue/media";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { pool, query } from "../lib/db";
import { chromium } from "@playwright/test";
import { search } from "../lib/market/search";
import { census } from "../lib/market/analytics";
import assert from "node:assert/strict";
import sharp from "sharp";
developmentOnly();
await mkdir("docs/white-label/wl-10.1/images", { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    baseURL: "http://localhost:3030",
    viewport: { width: 390, height: 844 },
  });
  async function view(n: number) {
    assert.equal((await search({}, "shops")).length, n);
    assert.equal((await p.goto("/"))?.status(), 200);
    await p.waitForTimeout(500);
    assert.equal((await p.locator(".mz-card").count()) > 0, n > 0);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await sharp(await p.screenshot({ fullPage: true }))
      .webp()
      .toFile("docs/white-label/wl-10.1/images/pilot-" + n + ".webp");
    console.log("Shops", n);
  }
  const [{ id }] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  const ids = (await search({}, "shops")).map((s) => s.store);
  await query("update stores set marketplace_visible=false where id=any($1)", [
    ids,
  ]);
  try {
    await view(0);
  } finally {
    await query("update stores set marketplace_visible=true where id=any($1)", [
      ids,
    ]);
  }
  if (ids.length === 3) await view(3);
  for (const [i, name] of [
    "River",
    "Jade",
    "Pearl",
    "Star",
    "Cloud",
    "Orchid",
    "Moon",
  ].entries()) {
    const slug = "pilot" + i;
    if (!(await resolve(slug + ".localhost"))) {
      await administer(id, {
        action: "create",
        slug,
        name: name + " Studio",
        owner: id,
      });
      await administer(id, { action: "ACTIVE", slug });
    }
    const store = (await resolve(slug + ".localhost"))!;
    await query(
      "update stores set marketplace_visible=true,catalogue_opt_in=now(),catalogue_web=true where id=$1",
      [store.id],
    );
    if ((await search({ shop: slug })).length) continue;
    const file = new File(
      [
        new Uint8Array(
          await readFile(
            "public/studio/shop" + [19, 23, 38, 44, 48, 49, 52][i] + ".webp",
          ),
        ),
      ],
      "demo.webp",
      { type: "image/webp" },
    );
    const asset = await upload(store, id, file, {});
    await execute(store, id, randomUUID(), {
      action: "save",
      publish: true,
      product: {
        name: name + " collection",
        category: "fashion",
        channels: { web: true, market: true, app: true },
        price: 18000 + i * 2000,
        media: [asset.id],
        variants: [{ tracked: true, initial: 5 }],
      },
    });
  }
  await census();
  await view(10);
} finally {
  await browser.close();
  await pool.end();
}
