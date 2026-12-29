import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pool, query } from "../lib/db";
import { developmentOnly } from "../lib/commerce/development";
import { resolve } from "../lib/commerce/stores";
import { execute } from "../lib/catalogue/service";
import { upload } from "../lib/catalogue/media";
developmentOnly();
try {
  const s = (await resolve("goldenrose.localhost"))!;
  const [{ id }] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  for (const [name, n, price] of [
    ["City bag", 6, 58000],
    ["Sunday cotton", 4, 36000],
    ["Blue wrap dress", 2, 48000],
    ["Rose satin", 3, 53000],
    ["Weekend tote", 6, 39000],
  ] as const) {
    if (
      (
        await query(
          "select id from shop_products where store_id=$1 and data->>'name'=$2",
          [s.id, name],
        )
      ).length
    )
      continue;
    const m = await upload(
      s,
      id,
      new File(
        [new Uint8Array(await readFile("public/studio/shop" + n + ".webp"))],
        "photo.webp",
        { type: "image/webp" },
      ),
      {},
    );
    await execute(s, id, randomUUID(), {
      action: "save",
      publish: true,
      product: { name, price, media: [m.id], position: n },
    });
  }
} finally {
  await pool.end();
}
