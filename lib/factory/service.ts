import { randomBytes } from "node:crypto";
import { z } from "zod";
import { identity } from "../commerce/applications";
import { transaction } from "../commerce/stores";
import { domain } from "../commerce/host";
import { ensure, profile, validate } from "../commerce/profile";
import { buildCommand } from "../builds/service";
import { storage } from "../builds/storage";
import { sha } from "../builds/manifest";
import { templateKeys } from "../mobile/contracts";
import { query } from "../db";
import type { PoolClient } from "pg";
const label = z
  .string()
  .trim()
  .min(1)
  .max(48)
  .regex(/^[\p{L}\p{M}\p{N} .&'_-]+$/u);
const form = z.object({
  name: label,
  display: label,
  slug: z.string().regex(/^[a-z][a-z0-9]{1,61}$/),
  email: z.email().toLowerCase(),
  category: z.string().trim().min(1).max(100),
  locale: z.enum(["my", "en"]),
  template: z.enum(templateKeys),
  primary: z.string(),
  secondary: z.string(),
  mall: z.boolean(),
  pickup: z.boolean(),
  existing: z.boolean(),
});
async function invitation(
  db: PoolClient,
  actor: string,
  id: string,
  email: string,
) {
  const secret = randomBytes(32).toString("base64url");
  const {
    rows: [invite],
  } = await db.query(
    "INSERT INTO merchant_invites(kind,application,recipient,role,digest,expires_at,issuer) VALUES('CLAIM',$1,$2,'OWNER',$3,now()+interval '48 hours',$4) RETURNING id",
    [id, email, sha(secret), actor],
  );
  return process.env.APP_URL + "/open-store?join=" + invite.id + "#" + secret;
}
export async function create(
  actor: string,
  key: string,
  input: unknown,
  logo?: Buffer,
  splash?: Buffer,
) {
  const spec = form.parse(input),
    id = z.uuid().parse(key),
    host = domain(spec.slug);
  return transaction(actor, async (db, audit) => {
    await identity(db, actor, true);
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,375))", [
      host,
    ]);
    const {
      rows: [old],
    } = await db.query(
      "SELECT id FROM factory_jobs WHERE id=$1 AND actor=$2 AND spec=$3::jsonb AND logo IS NOT DISTINCT FROM $4::bytea AND splash IS NOT DISTINCT FROM $5::bytea",
      [id, actor, spec, logo, splash],
    );
    if (old) return { id };
    const p = profile.parse(spec);
    await validate(db, p);
    let store, owner;
    if (spec.existing) {
      const {
        rows: [existing],
      } = await db.query(
        `SELECT s.id,m.user_id FROM stores s JOIN store_memberships m ON m.store_id=s.id JOIN users u ON u.id=m.user_id
 WHERE s.slug=$1 AND s.status='ACTIVE' AND m.role='OWNER' AND m.status='ACTIVE' AND u.email_verified AND lower(u.email)=$2 AND NOT u.suspended AND u.deleted_at IS NULL FOR SHARE`,
        [spec.slug, spec.email],
      );
      ensure(existing);
      store = existing.id;
      owner = existing.user_id;
    } else {
      await db.query(
        `INSERT INTO merchant_applications(id,method,creator,owner_email,status,profile,logo,hostname,reserved_until,submitted_at)
 VALUES($1,'ASSISTED',$2,$3,'SUBMITTED',$4,$5,$6,now()+interval '7 days',now())`,
        [id, actor, spec.email, p, logo, host],
      );
    }
    await db.query(
      "INSERT INTO factory_jobs(id,actor,slug,spec,logo,splash,store,owner_id,state) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",
      [
        id,
        actor,
        spec.slug,
        spec,
        logo,
        splash,
        store,
        owner,
        store ? "APPLICATION" : "INVITED",
      ],
    );
    await audit(store ?? null, "factory.create", id, {
      existing: spec.existing,
      consent: spec.mall,
    });
    return {
      id,
      link: store ? undefined : await invitation(db, actor, id, spec.email),
    };
  });
}
export async function control(actor: string, key: string, action: string) {
  const id = z.uuid().parse(key);
  return transaction(actor, async (db, audit) => {
    await identity(db, actor, true);
    const {
      rows: [j],
    } = await db.query("SELECT * FROM factory_jobs WHERE id=$1 FOR UPDATE", [
      id,
    ]);
    ensure(j);
    const exec = (sql: string) => db.query(sql, [id]);
    await audit(
      j.store,
      "factory." +
        z
          .enum([
            "invite",
            "revoke",
            "cancel",
            "retry",
            "rebuild",
            "CUSTOMER",
            "MERCHANT",
            "disable",
            "resume",
          ])
          .parse(action),
      id,
    );
    if (action === "retry" && j.state === "CANCELLED") {
      if (!j.store)
        ensure(
          (
            await exec(
              "UPDATE merchant_applications SET status='SUBMITTED',reserved_until=now()+interval '7 days' WHERE id=$1 AND status='WITHDRAWN'",
            )
          ).rowCount,
        );
      await exec(
        "UPDATE factory_jobs SET state=CASE WHEN store IS NULL THEN 'INVITED' WHEN app IS NULL THEN 'APPLICATION' ELSE 'SIGNING' END,failure=null,build=null,request_key=gen_random_uuid(),updated=now() WHERE id=$1",
      );
      if (
        !j.store &&
        !(
          await exec(
            "SELECT FROM merchant_applications WHERE id=$1 AND applicant IS NOT NULL",
          )
        ).rowCount
      )
        return { link: await invitation(db, actor, id, j.spec.email) };
      return {};
    }
    if (action === "invite" || action === "revoke" || action === "cancel") {
      if (!j.spec.existing)
        await exec(
          "SELECT id FROM merchant_applications WHERE id=$1 FOR UPDATE",
        );
      await exec(
        "UPDATE merchant_invites SET status='REVOKED',revoked_at=now() WHERE application=$1 AND status='PENDING'",
      );
      await exec(
        "UPDATE factory_grants SET revoked=now() WHERE job=$1 AND revoked IS NULL",
      );
      if (action === "invite") {
        ensure(
          j.state === "INVITED" &&
            (
              await exec(
                "UPDATE merchant_applications SET reserved_until=now()+interval '7 days' WHERE id=$1 AND applicant IS NULL AND status='SUBMITTED'",
              )
            ).rowCount,
        );
        return { link: await invitation(db, actor, id, j.spec.email) };
      }
      if (action === "cancel") {
        if (
          j.build &&
          (
            await exec(
              "SELECT FROM android_builds WHERE id=(SELECT build FROM factory_jobs WHERE id=$1) AND status IN ('RUNNING','QUEUED','VERIFYING','UPLOADING')",
            )
          ).rowCount
        )
          await buildCommand(
            actor,
            { action: "cancel", id: j.build },
            db,
            audit,
          );
        await exec(
          "UPDATE factory_jobs SET state='CANCELLED',lease=null,until_at=null WHERE id=$1",
        );
        if (!j.store)
          await exec(
            "UPDATE merchant_applications SET reserved_until=null,status='WITHDRAWN' WHERE id=$1 AND store_id IS NULL AND status='SUBMITTED'",
          );
      }
    } else if (action === "disable" || action === "resume") {
      ensure(
        (
          await db.query(
            "UPDATE factory_signers SET suspended=$2 WHERE app=$1",
            [j.app, action === "disable"],
          )
        ).rowCount,
      );
      if (action === "disable")
        await exec(
          "UPDATE factory_grants SET revoked=now() WHERE job=$1 AND revoked IS NULL",
        );
    } else if (action === "retry" || action === "rebuild") {
      ensure(
        action === "retry"
          ? j.state === "FAILED"
          : ["READY", "PARTIALLY_READY"].includes(j.state),
      );
      await exec(
        "UPDATE factory_jobs SET state=CASE WHEN store IS NULL THEN 'INVITED' WHEN app IS NULL THEN 'APPLICATION' ELSE 'SIGNING' END, failure=null,build=null,request_key=gen_random_uuid(),until_at=null,lease=null,updated=now() WHERE id=$1",
      );
      await exec(
        "UPDATE factory_grants SET revoked=now() WHERE job=$1 AND revoked IS NULL",
      );
    } else {
      ensure(["READY", "PARTIALLY_READY"].includes(j.state));
      const token = randomBytes(32).toString("base64url");
      await db.query(
        "UPDATE factory_grants SET revoked=now() WHERE job=$1 AND kind=$2 AND revoked IS NULL",
        [id, action],
      );
      const {
        rows: [file],
      } = await db.query(
        action === "CUSTOMER"
          ? "SELECT id FROM android_artifacts WHERE build=$1 AND kind='APK' AND deleted IS NULL AND expires>now()"
          : "SELECT r.id FROM merchant_releases r JOIN mobile_applications m ON m.id=r.app WHERE r.origin=$1 AND r.status='CURRENT' AND m.status='ACTIVE' AND NOT m.maintenance AND m.minimum_build<=r.version",
        [action === "CUSTOMER" ? j.build : process.env.APP_URL],
      );
      ensure(file);
      await db.query(
        "INSERT INTO factory_grants(job,digest,kind,artifact,release,expires) VALUES($1,$2,$3,$4,$5,now()+interval '48 hours')",
        [
          id,
          sha(token),
          action,
          action === "CUSTOMER" ? file.id : null,
          action === "MERCHANT" ? file.id : null,
        ],
      );
      return { link: process.env.APP_URL + "/factory-download#" + token };
    }
    return {};
  });
}
export async function redeem(token: string, user?: string) {
  const digest = sha(
    z
      .string()
      .regex(/^[\w-]{43}$/)
      .parse(token),
  );
  const sql = `SELECT j.id,g.kind,coalesce(f.object_key,r.object_key) object_key,coalesce(f.digest,r.digest) digest
 FROM factory_grants g JOIN factory_jobs j ON j.id=g.job JOIN stores s ON s.id=j.store AND s.status='ACTIVE'
 JOIN mobile_applications a ON a.id=j.app AND a.store_id=s.id AND a.status='ACTIVE' AND NOT a.maintenance
 JOIN android_builds b ON b.app=a.id AND b.id=j.build AND b.status='SUCCEEDED'
 LEFT JOIN android_artifacts f ON f.build=b.id AND f.id=g.artifact AND f.kind='APK' AND f.deleted IS NULL AND f.expires>now()
 LEFT JOIN merchant_releases r ON r.id=g.release AND r.origin=$2 AND r.status='CURRENT' AND EXISTS(SELECT FROM mobile_applications m WHERE m.id=r.app AND m.status='ACTIVE' AND NOT m.maintenance AND m.minimum_build<=r.version)
 WHERE g.digest=$1 AND g.revoked IS NULL AND g.expires>now() AND j.state IN ('READY','PARTIALLY_READY')
 AND NOT EXISTS(SELECT FROM factory_signers WHERE app=a.id AND suspended)
 AND ((g.kind='CUSTOMER' AND f.id IS NOT NULL AND g.release IS NULL) OR (g.kind='MERCHANT' AND EXISTS(SELECT FROM store_memberships member JOIN users u ON u.id=member.user_id WHERE member.store_id=j.store AND member.user_id=$3 AND member.status='ACTIVE' AND NOT u.suspended AND u.deleted_at IS NULL) AND r.id IS NOT NULL AND g.artifact IS NULL))`;
  const args = [digest, process.env.APP_URL, user];
  const [file] = await query(sql, args);
  ensure(file);
  const bytes = await storage().get(file.object_key);
  ensure(sha(bytes) === file.digest);
  ensure(
    (
      await query(
        "INSERT INTO factory_events(job,action) SELECT id,kind||'_DOWNLOAD' FROM (" +
          sql +
          ") valid RETURNING seq",
        args,
      )
    ).length,
  );
  return { bytes, kind: file.kind };
}
