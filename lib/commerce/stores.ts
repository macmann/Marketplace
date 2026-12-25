import type { PoolClient } from "pg";
import { randomUUID } from "node:crypto";
import { pool, query } from "../db";
import { classify, config, domain } from "./host";

const read = ["store.read", "store.settings.read"];
export const permissions = {
  OWNER: [
    ...read,
    "store.update",
    "store.settings.update",
    "store.members.read",
    "store.members.manage",
    "store.audit.read",
  ],
  MANAGER: [
    ...read,
    "store.update",
    "store.settings.update",
    "store.members.read",
  ],
  STAFF: read,
  FULFILMENT: read,
  VIEWER: read,
} as const;
export type Role = keyof typeof permissions;
export type Store = {
  id: string;
  slug: string;
  hostname: string;
  status: string;
  display_name: string;
  description: string;
  locale: string;
  currency: string;
  timezone: string;
  accent: string;
};
export const eligibleStore = ` FROM store_domains d JOIN stores s ON s.id=d.store_id
 WHERE d.active AND d.verified_at IS NOT NULL AND s.status='ACTIVE'
 AND EXISTS (SELECT 1 FROM store_memberships owner JOIN users account ON account.id=owner.user_id
 WHERE owner.store_id=s.id AND owner.role='OWNER' AND owner.status='ACTIVE'
 AND NOT account.suspended AND account.deleted_at IS NULL)`;
const lookup = `SELECT s.id,s.slug,d.hostname,s.status,s.display_name,s.description,s.locale,s.currency,s.timezone,s.accent ${eligibleStore} AND d.hostname=$1`;
export async function resolve(raw: string) {
  const host = classify(raw);
  if (host.kind !== "STOREFRONT") return null;
  const [store] = await query<Store>(lookup, [host.hostname]);
  return store ? Object.freeze(store) : null;
}
export async function transaction<T>(
  actor: string,
  work: (
    db: PoolClient,
    audit: (
      store: string | null,
      action: string,
      target: string,
      details?: object,
    ) => Promise<void>,
  ) => Promise<T>,
) {
  if (!config().enabled) throw Error("Disabled");
  const db = await pool.connect(),
    correlation = randomUUID();
  try {
    await db.query("BEGIN");
    const result = await work(
      db,
      async (store, action, target, details = {}) => {
        await db.query(
          "INSERT INTO store_events(store_id,actor_id,action,target,details,correlation) VALUES($1,$2,$3,$4,$5,$6)",
          [store, actor, action, target, details, correlation],
        );
      },
    );
    await db.query("COMMIT");
    return result;
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}
type Member = {
  user: string;
  role: Role;
  status: "ACTIVE" | "SUSPENDED" | "REVOKED";
};
export async function membership(
  db: PoolClient,
  store: string,
  actor: string,
  m: Member,
) {
  const result = await db.query(
    `INSERT INTO store_memberships(store_id,user_id,role,status,created_by,revoked_at)
 SELECT $1,id,$3,$4,$5,CASE WHEN $4='REVOKED' THEN now() END FROM users WHERE id=$2 AND (deleted_at IS NULL AND NOT suspended OR $4<>'ACTIVE')
 ON CONFLICT(store_id,user_id) DO UPDATE SET role=excluded.role,status=excluded.status,updated_at=now(),revoked_at=excluded.revoked_at RETURNING id`,
    [store, m.user, m.role, m.status, actor],
  );
  if (!result.rowCount) throw Error("Invalid member");
  await checkOwner(db, store);
  return result.rows[0].id as string;
}
async function checkOwner(db: PoolClient, id: string) {
  if (
    !(
      await db.query(
        "SELECT 1 FROM store_memberships m JOIN users u ON u.id=m.user_id WHERE store_id=$1 AND m.role='OWNER' AND m.status='ACTIVE' AND NOT u.suspended AND u.deleted_at IS NULL",
        [id],
      )
    ).rowCount
  )
    throw Error("Active owner required");
}
type Command =
  | { action: "list" }
  | { action: "create"; slug: string; name: string; owner: string }
  | ({ slug: string } & (
      | { action: "ACTIVE" | "SUSPENDED" | "ARCHIVED" }
      | { action: "assign" | "retire"; label: string }
      | { action: "member"; member: Member }
    ));
// Internal only. Actor comes from the authenticated operator, never an HTTP parameter.
export function administer(actor: string, c: Command) {
  return transaction(actor, async (db, audit) => {
    if (
      !(
        await db.query(
          "SELECT id FROM users WHERE id=$1 AND role='ADMIN' AND NOT suspended AND deleted_at IS NULL FOR SHARE",
          [actor],
        )
      ).rowCount
    )
      throw Error("Denied");
    if (c.action === "list") {
      await audit(null, "list", "stores");
      return (
        await db.query(
          "SELECT id,slug,display_name,status FROM stores ORDER BY slug",
        )
      ).rows;
    }
    const creating = c.action === "create";
    const [store] = (
      creating
        ? await db.query(
            "INSERT INTO stores(slug,display_name,created_by) VALUES($1,$2,$3) RETURNING id,status",
            [c.slug, c.name, actor],
          )
        : await db.query(
            "SELECT id,status FROM stores WHERE slug=$1 FOR UPDATE",
            [c.slug],
          )
    ).rows;
    if (!store || store.status === "ARCHIVED") throw Error("Unavailable");
    const id = store.id;
    if (c.action === "create" || c.action === "member") {
      const m: Member =
        c.action === "create"
          ? { user: c.owner, role: "OWNER", status: "ACTIVE" }
          : c.member;
      if (creating) await audit(id, "create", id);
      await audit(id, "membership", await membership(db, id, actor, m), {
        role: m.role,
        status: m.status,
      });
      if (!creating) return id;
    }
    if (c.action === "create" || c.action === "assign") {
      const host = domain(c.action === "create" ? c.slug : c.label);
      await db.query(
        "INSERT INTO store_domains(store_id,hostname,active,is_primary,verified_at) VALUES($1,$2,true,true,now())",
        [id, host],
      );
      await audit(id, "assign", host);
    } else if (c.action === "retire") {
      const host = domain(c.label);
      if (
        !(
          await db.query(
            "UPDATE store_domains SET active=false,updated_at=now() WHERE store_id=$1 AND hostname=$2 AND active",
            [id, host],
          )
        ).rowCount
      )
        throw Error("Unavailable");
      await audit(id, "retire", host);
    } else {
      if (
        !["ACTIVE", "SUSPENDED", "ARCHIVED"].includes(c.action) ||
        store.status === c.action
      )
        throw Error("Invalid transition");
      if (c.action === "ACTIVE") {
        await checkOwner(db, id);
        if (
          !(
            await db.query(
              "SELECT 1 FROM store_domains WHERE store_id=$1 AND active AND verified_at IS NOT NULL",
              [id],
            )
          ).rowCount
        )
          throw Error("Domain required");
      }
      await db.query(
        `UPDATE stores SET status=$2,updated_at=now(),
 activated_at=CASE WHEN $2='ACTIVE' THEN now() ELSE activated_at END,
 suspended_at=CASE WHEN $2='SUSPENDED' THEN now() ELSE suspended_at END,
 archived_at=CASE WHEN $2='ARCHIVED' THEN now() ELSE archived_at END
 WHERE id=$1`,
        [id, c.action],
      );
      await audit(id, c.action, id, { from: store.status });
    }
    return id;
  });
}
export async function authorizeStore(
  db: PoolClient,
  store: Readonly<Store>,
  actor: string,
  writes: boolean,
) {
  await db.query(
    "SELECT id FROM stores WHERE id=$1 " +
      (writes ? "FOR UPDATE" : "FOR SHARE"),
    [store.id],
  );
  const [current] = (
    await db.query<Store>(lookup + " AND s.id=$2", [store.hostname, store.id])
  ).rows;
  if (!current || classify(current.hostname).kind !== "STOREFRONT")
    throw Error("Denied");
  const [m] = (
    await db.query<{ role: Role; id: string; name: string }>(
      `SELECT m.id,m.role,u.name FROM store_memberships m JOIN users u ON u.id=m.user_id
 WHERE m.store_id=$1 AND m.user_id=$2 AND m.status='ACTIVE' AND NOT u.suspended AND u.deleted_at IS NULL`,
      [current.id, actor],
    )
  ).rows;
  if (!m) throw Error("denied");
  return { current, m };
}
type Operation =
  | { action: "rename"; name: string }
  | { action: "read" | "members" | "audit" }
  | { action: "settings"; locale: string; description: string; accent: string }
  | { action: "member"; member: Member };
export function manage(
  store: Readonly<Store>,
  actor: string,
  op: Operation = { action: "read" },
) {
  return transaction(actor, async (db, audit) => {
    // Serialize writes before reading membership, including concurrent owner changes.
    const writes = ["member", "settings", "rename"].includes(op.action);
    const { current, m } = await authorizeStore(db, store, actor, writes);
    const needed = {
      rename: "store.update",
      read: "store.read",
      members: "store.members.read",
      audit: "store.audit.read",
      settings: "store.settings.update",
      member: "store.members.manage",
    }[op.action];
    if (!m || !permissions[m.role].includes(needed)) throw Error("Denied");
    const auth = Object.freeze({
      ...m,
      userId: actor,
      storeId: current.id,
      permissions: Object.freeze([...permissions[m.role]]),
    });
    let rows;
    if (op.action === "members")
      rows = (
        await db.query(
          "SELECT id,user_id,role,status FROM store_memberships WHERE store_id=$1",
          [current.id],
        )
      ).rows;
    if (op.action === "audit")
      rows = (
        await db.query(
          "SELECT action,target,details,created_at FROM store_events WHERE store_id=$1 ORDER BY created_at DESC LIMIT 100",
          [current.id],
        )
      ).rows;
    if (op.action === "member") {
      const { role, status } = op.member;
      await audit(
        current.id,
        "membership",
        await membership(db, current.id, actor, op.member),
        { role, status },
      );
    }
    if (op.action === "rename") {
      await db.query(
        "UPDATE stores SET display_name=$2,brand_revision=brand_revision+1,updated_at=now() WHERE id=$1",
        [current.id, op.name],
      );
      await audit(current.id, "rename", current.id, {
        displayNameChanged: current.display_name !== op.name,
      });
    }
    if (op.action === "settings") {
      await db.query(
        "UPDATE stores SET locale=$2,description=$3,accent=$4,brand_revision=brand_revision+1,updated_at=now() WHERE id=$1",
        [current.id, op.locale, op.description, op.accent],
      );
      await audit(current.id, "settings", current.id, {
        locale: op.locale,
        accent: op.accent,
        descriptionChanged: current.description !== op.description,
      });
    }
    return { auth, store: Object.freeze(current), rows };
  });
}
