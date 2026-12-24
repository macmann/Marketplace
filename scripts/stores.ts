import { compare } from "bcryptjs";
import { readFileSync } from "node:fs";
import { pool, query } from "../lib/db";
import { administer } from "../lib/commerce/stores";
import { config } from "../lib/commerce/host";
try {
  if (!config().enabled || process.stdin.isTTY)
    throw Error("Enable white label and pipe administrator password via stdin");
  const [email, command] = process.argv.slice(2);
  const [actor] = await query(
    "SELECT id,password_hash FROM users WHERE email=$1 AND role='ADMIN' AND NOT suspended AND deleted_at IS NULL",
    [email.toLowerCase()],
  );
  if (
    !actor?.password_hash ||
    !(await compare(readFileSync(0, "utf8").trimEnd(), actor.password_hash))
  )
    throw Error("Denied");
  console.log(await administer(actor.id, JSON.parse(command)));
} finally {
  await pool.end();
}
