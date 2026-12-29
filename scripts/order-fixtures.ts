import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { developmentOnly } from "../lib/commerce/development";
import { resolve } from "../lib/commerce/stores";
import { execute } from "../lib/catalogue/service";
import { upload } from "../lib/catalogue/media";
import { pool, query } from "../lib/db";
import { configure } from "../lib/imports/settings";
import { simulation } from "../lib/imports/schema";
developmentOnly();
assert(simulation());
try {
  const [{ id: user }] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  await configure(
    user,
    {
      enabled: true,
      provider: "simulation",
      quota: 10000,
      daily: 1e8,
      monthly: 1e9,
    },
    {},
  );
  for (const slug of ["goldenrose", "novatech"]) {
    const store = (await resolve(slug + ".localhost"))!;
    const rose = slug === "goldenrose";
    if (rose)
      await query(
        "INSERT INTO telegram_links(store_id,actor,chat,active,consent) VALUES($1,$2,-900000001,true,false) ON CONFLICT(store_id,actor) DO NOTHING",
        [store.id, user],
      );
    const name = rose ? "Linen • Summer dress" : "Nova Phone";
    if (
      (
        await query(
          "SELECT 1 FROM shop_products WHERE store_id=$1 AND data->>'name'=$2",
          [store.id, name],
        )
      ).length
    )
      continue;
    const media = [];
    for (const n of rose ? [3, 2, 4] : [27, 26]) {
      const bytes = new Uint8Array(
        await readFile("public/studio/shop" + n + ".webp"),
      );
      media.push(
        (
          await upload(
            store,
            user,
            new File([bytes], "demo.webp", { type: "image/webp" }),
            {},
          )
        ).id,
      );
    }
    const variants = (
      rose
        ? ["Blue / S", "Blue / M", "White / S", "White / M"]
        : ["128 GB", "256 GB"]
    ).map((label, i) => ({
      label,
      tracked: true,
      initial: 10 + i,
      ...(rose ? {} : { price: 490000 + i * 80000 }),
    }));
    await execute(store, user, randomUUID(), {
      action: "save",
      publish: true,
      product: { name, price: rose ? 42000 : 490000, media, variants },
    });
  }
} finally {
  await pool.end();
}
