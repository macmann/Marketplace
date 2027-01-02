import { checkVault } from "../lib/factory/vault";
import { pool } from "../lib/db";
try {
  console.log("Restorable preview identities", await checkVault());
} catch {
  console.error("Preview vault verification failed");
  process.exitCode = 1;
} finally {
  await pool.end();
}
