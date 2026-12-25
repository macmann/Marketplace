import { readFileSync } from "node:fs";
import { pool } from "../lib/db";
import { passwordUser } from "../lib/auth";
import { operate } from "../lib/mobile/operator";
try {
  if (process.stdin.isTTY)
    throw Error("Supply administrator password on stdin");
  const [email, command] = process.argv.slice(2);
  const actor = await passwordUser(
    email.toLowerCase(),
    readFileSync(0, "utf8").replace(/\r?\n$/, ""),
  );
  if (!actor) throw Error("Denied");
  console.log(
    JSON.stringify(await operate(actor.id, JSON.parse(command)), null, 2),
  );
} finally {
  await pool.end();
}
