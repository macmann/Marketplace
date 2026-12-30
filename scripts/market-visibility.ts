import { developmentOnly } from "../lib/commerce/development";
import { pool, query } from "../lib/db";
import { execute } from "../lib/market/checkout";
import { search } from "../lib/market/search";
import { list } from "../lib/catalogue/read";
import { randomUUID } from "node:crypto";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
developmentOnly();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    baseURL: "http://localhost:3030",
    viewport: { width: 390, height: 844 },
  });
  const [abc] = await search({ shop: "abc" });
  const [rose] = await search({ shop: "goldenrose" });
  const buyer = { guest: randomUUID() };
  const call = (body: object) => execute(buyer, { ...body }, randomUUID());
  for (const row of [abc, rose]) {
    const [v] = await query(
      "select id from shop_balance where product=$1 and active order by available desc",
      [row.id],
    );
    await call({ action: "add", quantity: 1, product: row.id, variant: v.id });
  }
  const group = { store: abc.store, delivery: "d1", payment: "p1" };
  const customer = {
    name: "Pilot",
    phone: "09123456789",
    town: "",
    region: "",
    address: "",
    notes: "",
  };
  const [review] = await call({ action: "quote", groups: [group], customer });
  const result = await call({
    action: "submit",
    consent: true,
    customer,
    groups: [{ ...group, quote: review.quote }],
  });
  assert.equal(result.status, "success");
  assert.equal(result.children[0].snapshot.total, 32000);
  const cart = await call({ action: "cart" });
  assert.equal(cart.length, 1);
  assert.equal(cart[0].store, rose.store);
  const id = result.children[0].id;
  const path = "/shop/" + abc.id;
  const filtered = "/shop?q=linen&sort=low";
  await p.goto(filtered);
  await p
    .locator('a[href="' + path + '"]')
    .first()
    .click();
  await p.waitForURL("**" + path);
  assert.equal(
    await p.locator('link[rel="canonical"]').getAttribute("href"),
    "http://localhost:3030" + path,
  );
  assert.equal(
    JSON.parse(
      await p.locator('script[type="application/ld+json"]').first().innerText(),
    ).name,
    abc.name,
  );
  await p.goBack();
  assert(p.url().endsWith(filtered));
  const map = async () =>
    (await (await p.request.get("/sitemap.xml")).text()).includes(path);
  assert(await map());
  await query(
    "update shop_products set market_hold=true,market_feature=true where id=$1",
    [abc.id],
  );
  try {
    assert.equal(
      (await search({ featured: "yes" }, "products", [abc.id])).length,
      0,
    );
    assert(!(await map()));
    assert(
      !(await (await p.request.get(path)).text()).includes(
        'property="og:image"',
      ),
    );
    assert((await list(abc.store, "web", { id: abc.id })).products.length);
    await assert.rejects(call({ action: "reorder", id }));
    assert.equal((await call({ action: "detail", id })).id, id);
  } finally {
    await query(
      "update shop_products set market_hold=false,market_feature=false where id=$1",
      [abc.id],
    );
  }
  await call({ action: "reorder", id });
  assert.equal((await call({ action: "cart" })).length, 2);
  console.log(
    "Selected group, preserved sibling, back, metadata, hold, historical access and reorder passed",
  );
} finally {
  await browser.close();
  await pool.end();
}
