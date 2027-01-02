import type { PoolClient } from "pg";
import { query } from "../db";
import { transaction, membership } from "./stores";
import { domain, config } from "./host";
import { ensure, profile, split, validate } from "./profile";
import { z } from "zod";

export const selfEnabled = () =>
  config().enabled && process.env.MERCHANT_SELF_REGISTRATION_ENABLED === "true";
export async function identity(db: PoolClient, actor: string, admin = false) {
  const [u] = (
    await db.query(
      "SELECT id,email,email_verified,phone_verified,role FROM users WHERE id=$1 AND NOT suspended AND deleted_at IS NULL FOR SHARE",
      [actor],
    )
  ).rows;
  ensure(u && (!admin || u.role === "ADMIN"));
  return u;
}
export function start(actor: string, assisted: boolean, key: string) {
  return transaction(actor, async (db, audit) => {
    await identity(db, actor, assisted);
    ensure(assisted || selfEnabled());
    const [r] = (
      await db.query(
        "INSERT INTO merchant_applications(id,method,creator,applicant) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id",
        [key, assisted ? "ASSISTED" : "SELF", actor, assisted ? null : actor],
      )
    ).rows;
    if (r) {
      await audit(null, "application.created", r.id);
      return r.id as string;
    }
    const [old] = (
      await db.query(
        "SELECT id FROM merchant_applications WHERE creator=$1 AND (id=$2 OR ($3=false AND method='SELF' AND status IN ('DRAFT','SUBMITTED','UNDER_REVIEW','CHANGES_REQUESTED'))) ORDER BY created_at DESC LIMIT 1",
        [actor, key, assisted],
      )
    ).rows;
    ensure(old, "stale");
    return old.id as string;
  });
}
export async function available(label: string, id: string) {
  ensure(config().enabled);
  const host = domain(label);
  return !(
    await query(
      `SELECT FROM store_domains WHERE hostname=$1 UNION ALL SELECT FROM merchant_applications WHERE hostname=$1 AND id<>$2 AND reserved_until>now()`,
      [host, id],
    )
  ).length;
}
export type Edit = {
  revision: number;
  step: number;
  input: unknown;
  label: string;
  email: string;
  image?: Buffer | null;
  submit: boolean;
};
export function save(actor: string, id: string, e: Edit) {
  return transaction(actor, async (db, audit) => {
    const [a] = (
      await db.query(
        "SELECT * FROM merchant_applications WHERE id=$1 FOR UPDATE",
        [id],
      )
    ).rows;
    ensure(a);
    const operator = a.method === "ASSISTED" && !a.applicant;
    const u = await identity(db, actor, operator);
    ensure(operator || a.applicant === actor);
    ensure(a.method !== "SELF" || selfEnabled());
    ensure(
      a.revision === e.revision &&
        ["DRAFT", "CHANGES_REQUESTED"].includes(a.status),
      "stale",
    );
    const p = profile.parse(e.input);
    let host = null;
    if (e.label) {
      try {
        host = domain(e.label.trim().toLowerCase());
      } catch {
        throw Error("address");
      }
    }
    const email = operator ? e.email.trim().toLowerCase() : a.owner_email;
    ensure(!email || email.length <= 254, "email");
    if (e.submit) {
      await validate(db, p);
      ensure(host, "address");
      if (operator) ensure(z.email().safeParse(email).success, "email");
      else ensure(u.email_verified || u.phone_verified, "verify");
    }
    const [updated] = (
      await db.query(
        `UPDATE merchant_applications SET profile=$2,hostname=$3,reserved_until=CASE WHEN $3::text IS NULL THEN NULL WHEN $4 THEN 'infinity'::timestamptz ELSE now()+interval '72 hours' END,
 status=CASE WHEN $4 THEN 'SUBMITTED' ELSE status END,submitted_at=CASE WHEN $4 THEN now() ELSE submitted_at END,
 step=$5,revision=revision+1,owner_email=$6,logo=$7,updated_at=now() WHERE id=$1 RETURNING revision`,
        [
          id,
          p,
          host,
          e.submit,
          e.step,
          email,
          e.image === undefined ? a.logo : e.image,
        ],
      )
    ).rows;
    if (
      e.image !== undefined ||
      p.primary !== a.profile.primary ||
      p.secondary !== a.profile.secondary
    )
      await audit(null, "application.brand", id, {
        revision: updated.revision,
      });
    if (e.submit || a.hostname !== host)
      await audit(
        null,
        e.submit ? "application.submitted" : "reservation",
        id,
        { revision: updated.revision },
      );
    return updated.revision as number;
  });
}
const transitions: Record<string, string[]> = {
  SUBMITTED: ["UNDER_REVIEW"],
  UNDER_REVIEW: ["APPROVED", "REJECTED", "CHANGES_REQUESTED"],
};
export function decide(
  actor: string,
  id: string,
  revision: number,
  next: string,
  feedback = "",
  note = "",
) {
  return transaction(actor, async (db, audit) => {
    const [a] = (
      await db.query(
        "SELECT * FROM merchant_applications WHERE id=$1 FOR UPDATE",
        [id],
      )
    ).rows;
    ensure(a && a.revision === revision && !a.store_id, "stale");
    const withdraw = next === "WITHDRAWN";
    await identity(db, actor, !withdraw);
    if (withdraw)
      ensure(
        (a.applicant ?? a.creator) === actor &&
          ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "CHANGES_REQUESTED"].includes(
            a.status,
          ),
      );
    else ensure(transitions[a.status]?.includes(next), "stale");
    if (["REJECTED", "CHANGES_REQUESTED"].includes(next))
      ensure(feedback.trim(), "reason");
    if (next === "APPROVED") ensure(a.applicant && a.hostname, "claim");
    await db.query(
      "INSERT INTO merchant_reviews(application,reviewer,revision,previous,decision,feedback,internal_note) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [
        id,
        actor,
        revision,
        a.status,
        next,
        withdraw ? "" : feedback,
        withdraw ? "" : note,
      ],
    );
    await db.query(
      `UPDATE merchant_applications SET status=$2,revision=revision+1,updated_at=now(), reserved_until=CASE WHEN $2 IN ('WITHDRAWN','REJECTED') THEN NULL WHEN $2='CHANGES_REQUESTED' THEN now()+interval '7 days' ELSE reserved_until END WHERE id=$1`,
      [id, next],
    );
    if (["WITHDRAWN", "REJECTED", "CHANGES_REQUESTED"].includes(next))
      await db.query(
        "UPDATE merchant_invites SET status='REVOKED',revoked_at=now() WHERE application=$1 AND status='PENDING'",
        [id],
      );
    await audit(null, "application." + next, id, { revision });
  });
}
type Work = Parameters<Parameters<typeof transaction>[1]>;
export function publish(actor: string, id: string, revision: number) {
  return transaction(actor, (db, audit) =>
    publishStore(actor, id, revision, db, audit),
  );
}
export async function publishStore(
  actor: string,
  id: string,
  revision: number,
  db: Work[0],
  audit: Work[1],
) {
  await identity(db, actor, true);
  const [a] = (
    await db.query(
      "SELECT * FROM merchant_applications WHERE id=$1 AND reserved_until>now() FOR UPDATE",
      [id],
    )
  ).rows;
  ensure(
    a &&
      a.revision === revision &&
      a.status === "APPROVED" &&
      a.applicant &&
      !a.store_id,
    "stale",
  );
  const owner = await identity(db, a.applicant);
  ensure(owner.phone_verified || owner.email_verified, "verify");
  const p = profile.parse(a.profile);
  await validate(db, p);
  const slug = a.hostname.split(".")[0];
  ensure(domain(slug) === a.hostname, "address");
  const [s] = (
    await db.query(
      "INSERT INTO stores(slug,display_name,description,locale,accent,created_by,public_info,logo) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id",
      [
        slug,
        p.name,
        p.description,
        p.locale,
        p.primary,
        actor,
        split(p),
        a.logo,
      ],
    )
  ).rows;
  await membership(db, s.id, actor, {
    user: a.applicant,
    role: "OWNER",
    status: "ACTIVE",
  });
  await db.query(
    "UPDATE merchant_applications SET store_id=$2,reserved_until=NULL,revision=revision+1,updated_at=now() WHERE id=$1",
    [id, s.id],
  );
  await db.query(
    "INSERT INTO store_domains(store_id,hostname,active,is_primary,verified_at) VALUES($1,$2,true,true,now())",
    [s.id, a.hostname],
  );
  await db.query(
    "UPDATE stores SET status='ACTIVE',activated_at=now() WHERE id=$1",
    [s.id],
  );
  await audit(s.id, "create", s.id);
  await audit(s.id, "membership", a.applicant, {
    role: "OWNER",
    status: "ACTIVE",
  });
  await audit(s.id, "assign", a.hostname);
  await audit(s.id, "published", id, {
    revision,
    owner: a.applicant,
    hostname: a.hostname,
  });
  return s.id as string;
}
