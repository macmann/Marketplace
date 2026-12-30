import { pool, query } from "../db";
import { flag } from "../orders/model";
export function policy() {
  return {
    days: Math.min(
      3650,
      Math.max(90, parseInt(process.env.MARKET_RETENTION_DAYS || "") || 120),
    ),
    batch: Math.max(
      1,
      Math.min(500, parseInt(process.env.MARKET_RETENTION_BATCH || "") || 100),
    ),
    enabled: flag("MARKET_RETENTION"),
  };
}
export async function cleanup(actor: string, apply = false) {
  const { days, batch, enabled } = policy();
  if (apply && !enabled) throw Error("disabled");
  const db = await pool.connect();
  const counts: Record<string, number> = {};
  try {
    await db.query("begin");
    await db.query("select pg_advisory_xact_lock(854120)");
    for (const [table, condition] of [
      [
        "market_marks",
        "touched<$1 and (kind='recent' or principal like 'market:g:%')",
      ],
      [
        "shop_baskets",
        "updated<$1 and principal like 'market:g:%' and not exists(select from market_checkouts c where c.principal=shop_baskets.principal)",
      ],
      [
        "market_checkouts",
        "created<$1 and not exists(select from shop_orders o where o.group_id=market_checkouts.id) and not exists(select from market_attempts a where a.checkout=market_checkouts.id)",
      ],
    ]) {
      const where = condition.replace("$1", "now()-$1*interval '1 day'");
      const candidates = `select ctid from ${table} where ${where} limit $2 for update skip locked`;
      const r = await db.query(
        apply
          ? `delete from ${table} where ctid in (${candidates})`
          : candidates,
        [days, batch],
      );
      counts[table] = r.rowCount || 0;
    }
    await db.query(
      "insert into market_cleanup(actor,dry,days,counts) values($1,$2,$3,$4)",
      [actor, !apply, days, counts],
    );
    await db.query("commit");
    return counts;
  } catch (e) {
    await db.query("rollback");
    throw e;
  } finally {
    db.release();
  }
}
export async function cleanupLog() {
  return query(
    "select created,dry,days,counts from market_cleanup order by id desc limit 10",
  );
}
