import { cleanup } from "../lib/market/retention";
import { pool } from "../lib/db";
try {
  console.log(await cleanup("cli", process.argv.includes("--apply")));
} finally {
  await pool.end();
}
