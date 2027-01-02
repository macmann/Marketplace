import { rotate } from "../lib/factory/vault";
import { pool } from "../lib/db";
try {
  if (!process.argv[2]) throw Error();
  await rotate(process.argv[2]);
  console.log("Rewrapped preview keys");
} catch {
  console.error("Rotation failed");
  process.exitCode = 1;
} finally {
  await pool.end();
}
