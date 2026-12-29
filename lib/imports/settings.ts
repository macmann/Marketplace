import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { config, simulation, gate, type Config } from "./schema";
import { query } from "../db";
import { transaction } from "../commerce/stores";
import { requireValue as check } from "../catalogue/model";
function key() {
  const k = Buffer.from(process.env.IMPORT_SECRET_KEY || "", "base64");
  check(k.length === 32);
  return k;
}
export function seal(field: string, value: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(field));
  return Buffer.concat([
    iv,
    cipher.update(value, "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
export function unlock(field: string, value: string) {
  const b = Buffer.from(value, "base64"),
    c = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
  c.setAAD(Buffer.from(field));
  c.setAuthTag(b.subarray(-16));
  return Buffer.concat([c.update(b.subarray(12, -16)), c.final()]).toString();
}
export async function settings() {
  const [row] = await query("SELECT * FROM import_config");
  return {
    cfg: config.parse(row.settings),
    heartbeat: row.heartbeat,
    masked: Object.keys(row.secrets),
    secret: (field: string) => unlock(field, row.secrets[field]),
  };
}
export async function configure(
  actor: string,
  input: unknown,
  keys: Record<string, string>,
) {
  const cfg = config.parse(input);
  check(!cfg.enabled || cfg.provider !== "simulation" || simulation());
  const secrets: Record<string, string> = {};
  for (const field of ["ai", "telegram", "hook"])
    if (keys[field]) {
      check(
        /^[A-Za-z0-9_-]{16,256}$/.test(keys[field]) ||
          (field !== "hook" && /^[\w.:-]{10,512}$/.test(keys[field])),
      );
      secrets[field] = seal(field, keys[field]);
    }
  await transaction(actor, async (db, audit) => {
    check(
      (
        await db.query(
          "SELECT 1 FROM users WHERE id=$1 AND role='ADMIN' AND NOT suspended AND deleted_at IS NULL FOR SHARE",
          [actor],
        )
      ).rowCount,
    );
    await db.query(
      "UPDATE import_config SET settings=$1,secrets=secrets||$2,updated=now()",
      [cfg, secrets],
    );
    await audit(null, "imports.configure", actor, {
      cfg,
      changed: Object.keys(secrets),
    });
  });
}
export function active(c: Config) {
  return gate() && c.enabled && (c.provider !== "simulation" || simulation());
}
export function telegramEnabled(c: Config) {
  return (
    active(c) && c.telegram && process.env.TELEGRAM_INGEST_ENABLED === "true"
  );
}
