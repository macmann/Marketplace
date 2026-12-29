import { groupBaskets } from "../lib/orders/model";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  merge,
  command,
  phone,
  response,
  transitions,
  type Status,
} from "../lib/orders/model";

test("Only canonical catalogue identities and quantities reach the order service", () => {
  const line = { product: randomUUID(), variant: randomUUID(), quantity: 2 };
  const add = { action: "add", ...line };
  assert(command.safeParse(add).success);
  for (const extra of [
    { price: 0 },
    { source: "POS" },
    { importId: line.product },
    { quantity: 100 },
    { variant: "suggestion" },
  ])
    assert(!command.safeParse({ ...add, ...extra }).success);
  const items = merge([{ ...line, addedPrice: 32000 }], {
    ...line,
    addedPrice: 45000,
  });
  assert.deepEqual(items, [{ ...line, addedPrice: 32000, quantity: 4 }]);
  assert.deepEqual(merge(items, { ...line, quantity: 0 }, false), []);
  assert.throws(() => merge(items, { ...line, quantity: 99 }));
  assert.throws(() => merge(items, { ...line, product: randomUUID() }));
  assert.equal(phone("+95 (0) ၉-၁၂၃၄ ၅၆၇၈၉"), "09123456789");
  assert(!response.safeParse({ id: "ZS-123", state: "paid" }).success);
});
test("Payment, fulfilment and refund transitions remain independent", () => {
  const pending = {
    state: "pending",
    payment: "awaiting",
    fulfilment: "unfulfilled",
  };
  const staff = (s: Status) => transitions(s, false, true, false);
  const manager = (s: Status) => transitions(s, false, true, true);
  const customer = (s: Status) => transitions(s, false, true, false, true);
  assert(!staff(pending).approve);
  assert(!customer(pending).approve);
  assert.equal(customer(pending).cancel.state, "cancelled");
  assert(!manager(customer(pending).cancel).accept);
  const confirmed = manager(pending).accept;
  assert(!staff(confirmed).prepare);
  const paid = manager(confirmed).approve;
  assert.equal(manager(paid).cancel.payment, "refundPending");
  assert.equal(manager(manager(paid).cancel).refund.payment, "refunded");
  assert(!manager(manager(paid).cancel).dispatch);
  const cod = { ...confirmed, payment: "unpaid" };
  const delivered = staff(staff(staff(cod).prepare).dispatch).deliver;
  assert(!manager(delivered).complete);
  assert.equal(manager(manager(delivered).cash).complete.state, "completed");
  assert(!manager(manager(pending).reject).complete);
  assert(!customer({ ...pending, payment: "submitted" }).cancel);
});
test("Future merchant groups preserve separate lines for each store", () => {
  const stores = [randomUUID(), randomUUID()];
  const line = { product: randomUUID(), variant: randomUUID(), quantity: 1 };
  const second = { ...line, product: randomUUID(), variant: randomUUID() };
  const grouped = groupBaskets([
    { store: stores[0], line },
    { store: stores[1], line: second },
    { store: stores[0], line },
  ]);
  assert.deepEqual(grouped.get(stores[0]), [{ ...line, quantity: 2 }]);
  assert.deepEqual(grouped.get(stores[1]), [second]);
});
