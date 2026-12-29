import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { command, product, move } from "../lib/catalogue/model";
import { catalogue } from "../lib/catalogue/contracts";
test("Minimal MMK product and mixed Unicode labels have no mandatory SKU or stock", () => {
  const v = product.parse({ name: "နွေ Linen", price: 24000 });
  assert.equal(v.variants.length, 1);
  assert.equal(v.variants[0].tracked, false);
  assert.equal(v.channels.market, false);
  for (const price of [0.1, -1, Number.MAX_SAFE_INTEGER, "10"])
    assert(!product.safeParse({ price }).success);
});
test("Mutation boundary rejects tenant overrides, bulk overflow and forged balances", () => {
  assert(
    !command.safeParse({
      action: "save",
      publish: true,
      store: randomUUID(),
      product: {},
    }).success,
  );
  assert(!product.safeParse({ variants: [{ stock: 10 }] }).success);
  assert(
    !command.safeParse({
      action: "bulk",
      items: Array(41).fill({ id: randomUUID(), revision: 1 }),
      operation: "publish",
    }).success,
  );
  assert(
    !move.safeParse({
      kind: "sale",
      quantity: -1,
      variant: randomUUID(),
      reason: "Test",
    }).success,
  );
});
test("Public contract rejects cost, movement or merchant fields", () => {
  const p = {
    id: randomUUID(),
    name: "Dress",
    slug: "dress",
    price: 12000,
    currency: "MMK",
    original: null,
    featured: false,
    available: true,
    media: [{ id: randomUUID(), video: false }],
  };
  const payload = {
    store: randomUUID(),
    products: [p],
    categories: [],
    collections: [],
    more: false,
  };
  assert(catalogue.safeParse(payload).success);
  for (const key of ["cost", "sku", "history", "stock", "source"])
    assert(
      !catalogue.safeParse({ ...payload, products: [{ ...p, [key]: 1 }] })
        .success,
    );
});
