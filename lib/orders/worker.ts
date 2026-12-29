import { query } from "../db";
import { transaction, eligibleStore } from "../commerce/stores";
import { bot, type Transport } from "../imports/telegram";
import { settings } from "../imports/settings";
import { flag } from "./model";
import { expire } from "./service";
export async function notify(fake?: Pick<Transport, "send">, fixture?: string) {
  if (!flag("ORDER_TELEGRAM")) return false;
  let io = fake;
  if (!io) {
    const { cfg, secret, masked } = await settings();
    if (cfg.provider === "simulation" || !masked.includes("telegram"))
      return false;
    io = bot(secret("telegram"));
  }
  const job = await transaction("alerts", async (db) => {
    const [j] = (
      await db.query(
        `SELECT * FROM order_outbox WHERE status IN ('queued','sending') AND due<=now() AND ($1::uuid IS NULL OR store_id=$1) ORDER BY due FOR UPDATE SKIP LOCKED LIMIT 1`,
        [fixture || null],
      )
    ).rows;
    if (!j) return;
    if (j.tries >= 5) {
      await db.query("UPDATE order_outbox SET status='failed' WHERE id=$1", [
        j.id,
      ]);
      return;
    }
    j.tries++;
    await db.query(
      "UPDATE order_outbox SET status='sending',tries=$2,due=now()+interval '2 minutes' WHERE id=$1",
      [j.id, j.tries],
    );
    await db.query("INSERT INTO order_deliveries(job,attempt) VALUES($1,$2)", [
      j.id,
      j.tries,
    ]);
    return j;
  });
  if (!job) return false;
  const [recipient] = await query(
    `SELECT shop.hostname,shop.display_name,a.lang,o.ref,o.snapshot->>'total' total FROM
    (SELECT s.id,d.hostname,s.display_name ${eligibleStore} AND d.is_primary AND s.id=$1) shop
    JOIN order_alerts a ON a.store_id=shop.id AND a.actor=$2 AND a.chat=$3
    JOIN telegram_links t ON t.actor=a.actor AND t.store_id=shop.id AND t.active AND t.chat=a.chat
    JOIN store_memberships m ON m.store_id=shop.id AND m.user_id=a.actor AND m.status='ACTIVE' AND m.role IN ('OWNER','MANAGER')
    JOIN users u ON u.id=a.actor AND NOT u.suspended AND u.deleted_at IS NULL
    LEFT JOIN shop_orders o ON o.store_id=shop.id AND o.id=$4
    WHERE ($5='test' OR $5=ANY(a.events)) AND EXISTS (SELECT FROM order_outbox WHERE id=$6 AND status='sending' AND tries=$7)`,
    [
      job.store_id,
      job.actor,
      job.chat,
      job.order_id,
      job.event,
      job.id,
      job.tries,
    ],
  );
  let outcome = "revoked";
  if (recipient) {
    const my = recipient.lang === "my",
      title =
        job.event === "test"
          ? my
            ? "စမ်းသပ်ချက်"
            : "Test alert"
          : job.event === "new"
            ? my
              ? "အော်ဒါအသစ်"
              : "New order"
            : job.event === "payment"
              ? my
                ? "ငွေလွှဲမှတ်တမ်း"
                : "Payment evidence"
              : my
                ? "အော်ဒါပယ်ဖျက်"
                : "Order closed";
    try {
      await io.send(
        job.chat,
        [
          title,
          recipient.display_name,
          recipient.ref ? recipient.ref + " · " + recipient.total + " MMK" : "",
          "https://" +
            recipient.hostname +
            "/manage/orders" +
            (job.order_id ? "/" + job.order_id : ""),
        ].join("\n"),
      );
      outcome = "sent";
    } catch {
      outcome = "uncertain";
    }
  }
  await transaction("alerts", async (db) => {
    await db.query(
      "UPDATE order_deliveries SET outcome=$3 WHERE job=$1 AND attempt=$2",
      [job.id, job.tries, outcome],
    );
    await db.query(
      "UPDATE order_outbox SET status=$3,due=now()+$4*interval '1 second' WHERE id=$1 AND tries=$2 AND status='sending'",
      [
        job.id,
        job.tries,
        outcome === "uncertain"
          ? job.tries >= 5
            ? "failed"
            : "queued"
          : outcome,
        15 * 2 ** job.tries,
      ],
    );
  });
  return true;
}
export async function maintainOrders() {
  if (!flag("ORDER_MANAGEMENT")) return;
  for (const o of await query(
    "SELECT store_id,id FROM shop_orders WHERE deadline<=now() ORDER BY deadline LIMIT 25",
  ))
    await expire(o.store_id, o.id);
  await notify();
}
