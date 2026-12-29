import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pool, query } from "../lib/db";
import { developmentOnly } from "../lib/commerce/development";
import { resolve, administer } from "../lib/commerce/stores";
import { execute } from "../lib/catalogue/service";
import { upload, media } from "../lib/catalogue/media";
import { list } from "../lib/catalogue/read";
import { enabled } from "../lib/catalogue/model";
developmentOnly();
assert(enabled());
try {
  const [{ id: actor }] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  const a = (await resolve("goldenrose.localhost"))!,
    b = (await resolve("novatech.localhost"))!;
  const call = (input: unknown, key = randomUUID()) =>
    execute(a, actor, key, input);
  const art = async (n: number) =>
    new File(
      [new Uint8Array(await readFile("public/studio/shop" + n + ".webp"))],
      "dress.webp",
      { type: "image/webp" },
    );
  const create = async () => {
    const image = await upload(a, actor, await art(2), {});
    const [p] = await call({
      action: "save",
      publish: true,
      product: {
        name: "Rose Linen",
        price: 32000,
        media: [image.id],
        ...(process.argv.includes("--live") &&
        process.env.CHECKOUT_ENABLED === "true"
          ? { variants: [{ label: "Linen M" }] }
          : {}),
        featured: true,
      },
    });
    return p;
  };
  if (process.argv.includes("--live")) {
    if (process.env.PRODUCT_IMPORTS_ENABLED === "true") {
      const { configure } = await import("../lib/imports/settings");
      const { command, asset, history } = await import("../lib/imports/jobs");
      const { processOne } = await import("../lib/imports/worker");
      await configure(actor, { enabled: true, provider: "simulation" }, {});
      const media = [(await asset(a, actor, await art(2))).id];
      const { id } = await command(a, actor, {
        action: "submit",
        caption: "Rose Linen\n32,000 MMK",
        media,
        reference: "",
        consent: true,
      });
      await processOne();
      const { job } = await history(a, actor, id);
      const suggestion = job.suggestions.items[0];
      assert.equal(suggestion.price, 32000);
      assert.equal(suggestion.name, "Rose Linen");
      const { product } = await command(a, actor, {
        action: "draft",
        id,
        slot: 0,
        media,
      });
      const [draft] = (await list(a.id, "manage", { id: product })).products;
      assert.equal(draft.status, "draft");
      const publish = {
        action: "save",
        id: product,
        revision: draft.revision,
        publish: true,
        product: {
          name: suggestion.name,
          price: suggestion.price,
          media,
          featured: true,
          variants: [{ id: draft.variants[0].id, availability: "available" }],
        },
      };
      await assert.rejects(call(publish));
      await call({ ...publish, reviewed: true });
      assert.equal(
        (await list(a.id, "web", { id: product })).products[0].price,
        32000,
      );
      console.log("Verified assisted draft and explicit review");
    } else await create();
    console.log("Published Rose Linen");
  } else if (process.argv.includes("--change")) {
    const p = (await list(a.id, "manage", { q: "Rose Linen" })).products[0];
    await call({
      action: "save",
      id: p.id,
      reviewed: true,
      revision: p.revision,
      publish: true,
      product: {
        name: p.name,
        price: 45000,
        media: p.media.map((m: { id: string }) => m.id),
        variants: [{ id: p.variants[0].id, availability: "sold" }],
        featured: true,
      },
    });
    console.log("Updated price and availability");
  } else {
    for (const [slug, name] of [
      ["myabeauty", "Mya Beauty"],
      ["freshmart", "Fresh Mart"],
    ]) {
      if (!(await resolve(slug + ".localhost"))) {
        await administer(actor, { action: "create", slug, name, owner: actor });
        await administer(actor, { action: "ACTIVE", slug });
      }
    }
    const [{ id: wrong }] = await query(
      "select id from users where email='staff@wl.invalid'",
    );
    await assert.rejects(
      execute(a, wrong, randomUUID(), {
        action: "save",
        publish: false,
        product: {},
      }),
    );
    await assert.rejects(
      call({
        action: "save",
        publish: true,
        product: { name: "No media", price: 300 },
      }),
    );
    await assert.rejects(
      upload(a, actor, new File(["bad"], "bad.png", { type: "image/png" }), {}),
    );
    const image = await upload(a, actor, await art(3), {
      rotation: 1,
      crop: true,
    });
    await assert.rejects(media(a.id, image.id, "app", "card"));
    await assert.rejects(media(b.id, image.id, "manage", "card"));
    const [group] = await call({
      action: "collection",
      name: "New arrivals",
      position: 0,
      visible: true,
    });
    const [{ id: category }] = await query(
      "select id from categories where enabled limit 1",
    );
    const product = {
      name: "Silk • ပိုး",
      price: 25000,
      cost: 3000,
      media: [image.id],
      collections: [group.id],
      category,
      variants: [{ tracked: true, initial: 20, low: 3, sku: "SILK" }],
    };
    const save = { action: "save", product, publish: true };
    await assert.rejects(execute(b, actor, randomUUID(), save));
    const key = randomUUID(),
      [row] = await call(save, key);
    assert.deepEqual(await call(save, key), [row]);
    await assert.rejects(call({ ...save, publish: false }, key));
    const pub = async () => list(a.id, "app", { id: row.id });
    assert(!JSON.stringify(await pub()).match(/cost|SILK|stock|reserved/));
    await assert.rejects(list(b.id, "web", { id: row.id }));
    const own = async () =>
      (await list(a.id, "manage", { id: row.id })).products[0];
    const stock = async () => (await own()).variants[0];
    const variant = (await stock()).id;
    const move = (
      kind: string,
      quantity: number,
      key = randomUUID(),
      reservation?: string,
    ) =>
      call(
        {
          action: "adjust",
          move: { variant, kind, quantity, reservation, reason: "check" },
        },
        key,
      );
    const foreign = (command: unknown) =>
      execute(b, actor, randomUUID(), command);
    await assert.rejects(
      foreign({
        action: "adjust",
        move: {
          variant,
          kind: "receive",
          quantity: 5,
          reason: "Cross-store test",
        },
      }),
    );
    await assert.rejects(
      foreign({
        action: "bulk",
        operation: "archive",
        items: [{ id: row.id, revision: row.revision }],
      }),
    );
    await assert.rejects(
      foreign({
        action: "save",
        publish: false,
        product: { collections: [group.id] },
      }),
    );
    await assert.rejects(
      foreign({
        action: "save",
        publish: false,
        product: { media: [image.id] },
      }),
    );
    await assert.rejects(
      foreign({
        action: "save",
        publish: false,
        product: { variants: [{ id: variant }] },
      }),
    );
    const same = randomUUID();
    await Promise.all(
      Array.from({ length: 12 }, () => move("receive", 1, same)),
    );
    assert.equal((await stock()).stock, 21);
    const [hold] = await move("reserve", 5);
    assert.equal((await stock()).available, 16);
    await move("release", 5, randomUUID(), hold.id);
    await assert.rejects(move("release", 5, randomUUID(), hold.id));
    const [order] = await move("reserve", 1);
    await move("confirm", 1, randomUUID(), order.id);
    const results = await Promise.allSettled(
      Array.from({ length: 25 }, () => move("sale", 1)),
    );
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 20);
    assert.equal((await stock()).stock, 0);
    assert.equal((await pub()).products[0].available, false);
    await move("receive", 6);
    assert.equal((await stock()).available, 6);
    await move("damage", 2);
    await move("return", 1);
    await move("correction", 1);
    assert.equal((await stock()).stock, 6);
    const [expired] = await move("reserve", 6);
    await query(
      "UPDATE shop_movements SET expires=now()-interval '1 second' WHERE id=$1",
      [expired.id],
    );
    assert.equal((await stock()).available, 6);
    await assert.rejects(move("confirm", 6, randomUUID(), expired.id));
    await assert.rejects(call({ ...save, id: row.id, revision: row.revision }));
    const update = {
      ...save,
      id: row.id,
      revision: (await own()).revision,
      product: {
        ...product,
        channels: { web: true, app: true, market: true },
        variants: [{ id: variant, tracked: true }],
      },
    };
    await assert.rejects(call(update));
    const central = async () => list(a.id, "market", { id: row.id });
    try {
      await query("UPDATE stores SET marketplace_visible=true WHERE id=$1", [
        a.id,
      ]);
      await assert.rejects(call(update));
      const settings = (await list(a.id, "manage", {})).settings;
      await call({
        action: "channels",
        revision: settings.revision,
        app: false,
        web: true,
        optIn: true,
      });
      await assert.rejects(pub());
      await assert.rejects(media(a.id, image.id, "app", "card"));
      await call(update);
      assert.equal((await central()).products.length, 1);
    } finally {
      await call({
        action: "channels",
        revision: (await list(a.id, "manage", {})).settings.revision,
        app: true,
        web: true,
        optIn: false,
      });
      await query("UPDATE stores SET marketplace_visible=false WHERE id=$1", [
        a.id,
      ]);
    }
    await assert.rejects(central());
    const bulk = async (operation: string) =>
      call({
        action: "bulk",
        items: [{ id: row.id, revision: (await own()).revision }],
        operation,
      });
    await bulk("unpublish");
    await assert.rejects(pub());
    await assert.rejects(media(a.id, image.id, "web", "card"));
    await bulk("archive");
    await bulk("restore");
    await bulk("duplicate");
    assert.equal((await own()).status, "draft");
    await assert.rejects(list(b.id, "manage", { id: row.id }));
    await assert.rejects(pub());
    process.env.CATALOGUE_ENABLED = "false";
    await assert.rejects(pub());
    console.log(
      "Lifecycle, isolation, private media, eligibility, stale writes and 12 replay / 25 concurrent sale checks passed",
    );
  }
} finally {
  await pool.end();
}
