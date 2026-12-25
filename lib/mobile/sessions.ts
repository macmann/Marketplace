import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { pool, query } from "../db";
import { createPasswordAccount, digest, passwordUser } from "../auth";
import { identity, type App } from "./configuration";
import { ApiError, check } from "./contracts";

async function atomic<T>(fn: (db: PoolClient) => Promise<T>) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await fn(db);
    await db.query("COMMIT");
    return result;
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}
const secret = () => randomBytes(32).toString("base64url");
const dates =
  'id AS "sessionId", access_until AS "accessExpiresAt", expires_at AS "refreshExpiresAt"';
function credentials(
  row: Record<string, Date | string>,
  accessToken: string,
  refreshToken: string,
) {
  return {
    sessionId: row.sessionId,
    accessToken,
    refreshToken,
    tokenType: "Bearer",
    accessExpiresAt: new Date(row.accessExpiresAt).toISOString(),
    refreshExpiresAt: new Date(row.refreshExpiresAt).toISOString(),
  };
}
export async function register(input: {
  email: string;
  name: string;
  password: string;
}) {
  const created = await createPasswordAccount(input);
  check(created, "REGISTRATION_UNAVAILABLE");
  return { state: "VERIFICATION_REQUIRED" };
}
export async function login(
  app: App,
  build: number,
  email: string,
  password: string,
) {
  return atomic(async (db) => {
    const u = await passwordUser(email.toLowerCase(), password, db);
    check(u, "INVALID_CREDENTIALS");
    const [account] = (
      await db.query(
        "SELECT email_verified OR phone_verified AS verified FROM users WHERE id=$1",
        [u.id],
      )
    ).rows;
    check(account.verified, "VERIFICATION_REQUIRED");
    await identity(db, app.id, build, true);
    const access = secret(),
      refresh = secret();
    const [s] = (
      await db.query(
        `INSERT INTO mobile_sessions(user_id,application_id,access_digest,refresh_digest) VALUES($1,$2,$3,$4) RETURNING ${dates}`,
        [u.id, app.id, digest(access), digest(refresh)],
      )
    ).rows;
    return credentials(s, access, refresh);
  });
}
export async function rotate(app: App, build: number, token: string) {
  const key = digest(token);
  const result = await atomic(async (db) => {
    await identity(db, app.id, build, true);
    // A second transaction may be waiting on the same row. Its next SELECT
    // sees the winner's spent digest under PostgreSQL READ COMMITTED.
    const [s] = (
      await db.query(
        `SELECT s.id,s.revoked_at,s.expires_at>clock_timestamp() AS valid,
 NOT u.suspended AND u.deleted_at IS NULL AND (u.email_verified OR u.phone_verified) AS eligible
 FROM mobile_sessions s JOIN users u ON u.id=s.user_id WHERE s.application_id=$1 AND s.refresh_digest=$2 FOR UPDATE OF s`,
        [app.id, key],
      )
    ).rows;
    if (!s) {
      const replay = await db.query(
        `UPDATE mobile_sessions SET revoked_at=now(),reason='reuse' FROM mobile_spent_refresh old WHERE mobile_sessions.id=old.session_id AND old.digest=$1 AND application_id=$2 AND revoked_at IS NULL`,
        [key, app.id],
      );
      if (replay.rowCount) return null;
      throw new ApiError("SESSION_REVOKED");
    }
    check(!s.revoked_at, "SESSION_REVOKED");
    check(s.valid, "SESSION_EXPIRED");
    check(s.eligible, "ACCOUNT_UNAVAILABLE");
    await db.query(
      "INSERT INTO mobile_spent_refresh(digest,session_id) VALUES($1,$2)",
      [key, s.id],
    );
    const access = secret(),
      refresh = secret();
    const [row] = (
      await db.query(
        `UPDATE mobile_sessions SET access_digest=$2,refresh_digest=$3,access_until=least(expires_at,now()+interval '10 minutes'),rotated_at=now() WHERE id=$1 RETURNING ${dates}`,
        [s.id, digest(access), digest(refresh)],
      )
    ).rows;
    return credentials(row, access, refresh);
  });
  // Revoke on reuse even if concurrent requests came from the same device.
  // Report the error only after the revocation transaction commits.
  check(result, "SESSION_REVOKED");
  return result;
}
export async function authenticate(app: App, authorization: string | null) {
  const token = authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/i)?.[1];
  check(token, "AUTHENTICATION_REQUIRED");
  const [row] = await query(
    `SELECT s.id,s.user_id,s.revoked_at,s.access_until>now() AND s.expires_at>now() AS valid,
 u.name, NOT u.suspended AND u.deleted_at IS NULL AND (u.email_verified OR u.phone_verified) AS eligible
 FROM mobile_sessions s JOIN users u ON u.id=s.user_id WHERE s.application_id=$1 AND s.access_digest=$2`,
    [app.id, digest(token)],
  );
  check(row, "AUTHENTICATION_REQUIRED");
  check(!row.revoked_at, "SESSION_REVOKED");
  check(row.valid, "SESSION_EXPIRED");
  check(row.eligible, "ACCOUNT_UNAVAILABLE");
  return Object.freeze({
    app,
    user: row.user_id as string,
    name: row.name as string,
    session: row.id as string,
  });
}
type Context = Awaited<ReturnType<typeof authenticate>>;
export async function sessions(ctx: Context) {
  const rows = await query(
    `SELECT id,id=$3 AS current,issued_at AS "issuedAt",rotated_at AS "rotatedAt",expires_at AS "expiresAt"
 FROM mobile_sessions WHERE user_id=$1 AND application_id=$2 AND revoked_at IS NULL AND expires_at>now() ORDER BY issued_at DESC`,
    [ctx.user, ctx.app.id, ctx.session],
  );
  return rows.map((s) => ({
    ...s,
    issuedAt: s.issuedAt.toISOString(),
    rotatedAt: s.rotatedAt.toISOString(),
    expiresAt: s.expiresAt.toISOString(),
  }));
}
export async function revoke(ctx: Context, session: string | null) {
  const rows = await query(
    "UPDATE mobile_sessions SET revoked_at=now(),reason='logout' WHERE user_id=$1 AND application_id=$2 AND ($3::uuid IS NULL OR id=$3) AND revoked_at IS NULL RETURNING id",
    [ctx.user, ctx.app.id, session],
  );
  check(rows.length, "NOT_FOUND");
  return { revoked: true };
}
