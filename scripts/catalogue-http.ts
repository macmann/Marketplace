import assert from "node:assert/strict";
import { developmentOnly } from "../lib/commerce/development";
import { query, pool } from "../lib/db";
import { catalogue } from "../lib/catalogue/contracts";
developmentOnly();
try {
  const port = new URL(process.env.APP_URL!).port;
  const base = (host = "") =>
    "http://" + (host ? host + "." : "") + "localhost:" + port;
  const api = "/api/v1/catalogue";
  const [a, b] = await query(
    "select id,store_id from mobile_applications where identifier in ('online.zaysine.shops.goldenrose','online.zaysine.shops.novatech') order by identifier",
  );
  const mobile = (app: typeof a, q = "") =>
    fetch(base() + api + q, {
      headers: { "X-Application-Id": app.id, "X-Native-Build": "10" },
    });
  const read = async (r: Response) => {
    assert.equal(r.status, 200);
    assert.match(r.headers.get("cache-control")!, /no-store/);
    return catalogue.parse((await r.json()).data);
  };
  if (process.argv.includes("--disabled")) {
    for (const url of ["/products", "/manage/products", api])
      assert.equal((await fetch(base("goldenrose") + url)).status, 404);
    assert.equal((await mobile(a)).status, 404);
    assert.equal((await fetch(base("goldenrose"))).status, 200);
    console.log("Disabled endpoints and original homepage passed");
  } else {
    const result = await read(await mobile(a));
    assert.equal(result.store, a.store_id);
    const product = result.products.find((p) => p.name.includes("Linen"))!;
    assert(product);
    const id = "?id=" + product.id;
    const detail = (await read(await mobile(a, id))).products[0];
    assert(detail.variants!.length >= 1);
    assert.equal((await mobile(b, id)).status, 404);
    assert.equal((await mobile(b, "?media=" + detail.media[0].id)).status, 404);
    assert.equal(
      (
        await fetch(
          base("novatech") + "/products/" + encodeURIComponent(product.slug),
        )
      ).status,
      404,
    );
    const url = base("goldenrose") + api;
    assert.equal((await fetch(url + "?manage=1")).status, 403);
    assert.equal(
      (await fetch(url, { method: "POST", body: "{}" })).status,
      403,
    );
    const publicPage = await fetch(
      base("goldenrose") + "/products/" + encodeURIComponent(product.slug),
    );
    assert.match(await publicPage.text(), /og:image/);
    const data = await read(await mobile(b));
    const video = data.products.find((r) => r.media[0].video);
    if (video) {
      const media = "?media=" + video.media[0].id;
      assert.equal((await mobile(a, media)).status, 404);
      const partial = await fetch(
        base("novatech") + api + media + "&size=video",
        { headers: { range: "bytes=0-31" } },
      );
      assert.equal(partial.status, 206);
      assert.equal((await partial.arrayBuffer()).byteLength, 32);
      assert.equal(
        (await fetch(base("novatech") + api + media + "&size=source")).status,
        400,
      );
    }
    console.log(
      "Typed catalogue, mobile scope, cross-host detail and media denials, metadata, video ranges passed",
    );
  }
} finally {
  await pool.end();
}
