import { developmentOnly } from "../lib/commerce/development";
import { resolve } from "../lib/commerce/stores";
import { execute } from "../lib/catalogue/service";
import { upload } from "../lib/catalogue/media";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { pool, query } from "../lib/db";
import { search } from "../lib/market/search";
import { list } from "../lib/catalogue/read";
import assert from "node:assert/strict";
developmentOnly();
try {
  const store = (await resolve("abc.localhost"))!;
  const [{ id }] = await query(
    "select id from users where email='abc@wl.invalid'",
  );
  await query(
    "update stores set marketplace_visible=true,catalogue_opt_in=now(),catalogue_web=true,catalogue_app=true where id=$1",
    [store.id],
  );
  const file = new File(
    [new Uint8Array(await readFile("public/studio/shop27.webp"))],
    "demo.webp",
    { type: "image/webp" },
  );
  const asset = await upload(store, id, file, {});
  await execute(store, id, randomUUID(), {
    action: "save",
    publish: true,
    product: {
      name: "Orbit Phone",
      category: "electronics",
      channels: { web: true, market: true, app: true },
      price: 180000,
      media: [asset.id],
      variants: [{ tracked: true, initial: 5 }],
    },
  });
  const [row] = await search({ shop: "abc" });
  assert.equal(row.name, "Orbit Phone");
  assert.equal(+row.low, 180000);
  for (const channel of ["web", "app"] as const) {
    const [p] = (await list(store.id, channel, {})).products;
    assert.equal(p.id, row.id);
    assert.equal(p.name, row.name);
    assert.equal(p.price, +row.low);
  }
} finally {
  await pool.end();
}
