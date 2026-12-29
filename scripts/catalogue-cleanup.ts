// Sweep only unreferenced uploads, with the same tenant lock used for edits.
import { developmentOnly } from "../lib/commerce/development";
import { pool, query } from "../lib/db";
import { purge } from "../lib/catalogue/media";
developmentOnly();
const apply = process.argv.includes("--apply");
const unused = `m.created<now()-interval '30 days' AND NOT EXISTS(SELECT FROM product_imports i WHERE i.store_id=m.store_id AND m.id=ANY(i.media)) AND NOT EXISTS(SELECT FROM shop_products p WHERE p.store_id=m.store_id AND p.media @> ARRAY[m.id]) AND NOT EXISTS(SELECT FROM shop_collections c WHERE c.store_id=m.store_id AND c.cover=m.id)`;
try {
  const candidates = await query(
    `SELECT m.id,m.store_id FROM shop_media m WHERE ${unused} ORDER BY created LIMIT 100`,
  );
  console.log("Eligible in this batch", candidates.length);
  if (apply)
    for (const m of candidates) {
      const db = await pool.connect();
      try {
        await db.query("BEGIN");
        const { rowCount } = await db.query(
          "SELECT id FROM stores WHERE id=$1 FOR UPDATE SKIP LOCKED",
          [m.store_id],
        );
        if (
          rowCount &&
          (
            await db.query(
              `DELETE FROM shop_media m WHERE m.id=$1 AND m.store_id=$2 AND ${unused}`,
              [m.id, m.store_id],
            )
          ).rowCount
        )
          await purge(m.id);
        await db.query("COMMIT");
      } catch (e) {
        await db.query("ROLLBACK");
        throw e;
      } finally {
        db.release();
      }
    }
} finally {
  await pool.end();
}
