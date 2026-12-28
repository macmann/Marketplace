import { developmentOnly } from "../lib/commerce/development";
import { pool, query } from "../lib/db";
import { administer } from "../lib/commerce/stores";
developmentOnly();
try {
  const [operator] = await query(
    "SELECT id FROM users WHERE email='operator@wl.invalid' AND role='ADMIN'",
  );
  const slug = "shwecherry";
  if (!(await query("SELECT id FROM stores WHERE slug=$1", [slug])).length) {
    await administer(operator.id, {
      action: "create",
      slug,
      name: "Shwe Cherry Fashion",
      owner: operator.id,
    });
    await administer(operator.id, { action: "ACTIVE", slug });
  }
} finally {
  await pool.end();
}
