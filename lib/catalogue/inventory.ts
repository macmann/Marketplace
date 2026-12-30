import type { PoolClient } from "pg";
import { randomUUID } from "node:crypto";
import { requireValue as check, type Movement } from "./model";
// Called inside the authenticated command transaction after the tenant lock.
export async function adjust(
  db: PoolClient,
  store: string,
  actor: string | null,
  m:
    | Movement
    | { variant: string; kind: "initial"; quantity: number; reason: string },
  order: string | null = null,
  returnKey: string | null = null,
) {
  const { variant, kind, quantity, reason } = m;
  const {
    rows: [v],
  } = await db.query(
    "SELECT * FROM shop_variants WHERE store_id=$1 AND id=$2 AND (active OR $3) FOR UPDATE",
    [store, variant, !!order && kind === "return"],
  );
  check(v && (v.data.tracked || (order && kind === "return")));
  const {
    rows: [balance],
  } = await db.query("SELECT available FROM shop_balance WHERE id=$1", [
    variant,
  ]);
  const ref = "reservation" in m ? m.reservation : null;
  const close = kind === "release" || kind === "confirm";
  check(close === !!ref);
  if (close) {
    const { rowCount } = await db.query(
      "SELECT 1 FROM shop_movements h WHERE h.id=$1 AND h.variant=$2 AND h.quantity=$3 AND h.expires>clock_timestamp() AND NOT EXISTS(SELECT FROM shop_movements WHERE reservation=h.id)",
      [ref, variant, quantity],
    );
    check(rowCount, "conflict");
  }
  const delta =
    kind === "reserve" || kind === "release"
      ? 0
      : kind === "sale" ||
          kind === "damage" ||
          kind === "confirm" ||
          (kind === "correction" && m.decrease)
        ? -quantity
        : quantity;
  check(
    close || balance.available >= (kind === "reserve" ? quantity : -delta),
    "stock",
  );
  const next = v.stock + delta;
  check(next >= 0 && next <= 100000000, "stock");
  const id = randomUUID();
  await db.query("UPDATE shop_variants SET stock=$2 WHERE id=$1", [
    variant,
    next,
  ]);
  await db.query(
    `INSERT INTO shop_movements(id,store_id,variant,actor,kind,quantity,reason,balance,reservation,expires,order_id,return_key)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,CASE WHEN $5='reserve' THEN clock_timestamp()+interval '15 minutes' END,$10,$11)`,
    [
      id,
      store,
      variant,
      actor,
      kind,
      quantity,
      reason,
      next,
      ref,
      order,
      returnKey,
    ],
  );
  await db.query(
    "UPDATE shop_products SET revision=revision+1, updated=now() WHERE id=$1 AND $2::text<>'initial'",
    [v.product, kind],
  );
  return { id, balance: next, product: v.product };
}
