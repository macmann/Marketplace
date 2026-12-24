import { randomBytes, createHash } from "node:crypto";
import nodemailer from "nodemailer";
import { z } from "zod";
import { smtpConfiguration } from "../email";
import { query } from "../db";
import { identity } from "./applications";
import { lockStore, ensure } from "./profile";
import { transaction, membership, type Store } from "./stores";
import { config } from "./host";

const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export const central = () =>
  new URL(process.env.APP_URL || "https://" + config().root).origin;
async function send(to: string, text: string) {
  const smtp = smtpConfiguration();
  if (!smtp) return false;
  const local =
    smtp.host === "127.0.0.1" &&
    config().root === "localhost" &&
    central().startsWith("http://localhost:");
  try {
    const result = await nodemailer
      .createTransport({
        host: smtp.host,
        port: smtp.port,
        auth: smtp.auth,
        secure: smtp.secure,
        requireTLS: !local && !smtp.secure,
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 10000,
        disableFileAccess: true,
        disableUrlAccess: true,
      })
      .sendMail({
        from: smtp.from,
        to,
        subject: "ZaySine · Store team / ဆိုင်အဖွဲ့",
        text,
      });
    return result.accepted.length === 1;
  } catch {
    return false;
  }
}
type Request =
  | { application: string; store?: never }
  | { store: Store; application?: never };
type Action =
  | { action: "revoke" | "resend"; id: string }
  | { action: "invite"; email: string; role: string; transfer: boolean };
export async function invite(actor: string, target: Request, op: Action) {
  const result = await transaction(actor, async (db, audit) => {
    const store = target.store?.id ?? null,
      app = target.application ?? null;
    let email = "",
      role = "OWNER",
      kind = "CLAIM";
    if (target.store) {
      await lockStore(db, target.store, actor, true);
      if (op.action === "invite") {
        email = op.email.trim().toLowerCase();
        kind = op.transfer ? "TRANSFER" : "STAFF";
        role = op.transfer
          ? "OWNER"
          : z.enum(["MANAGER", "STAFF", "FULFILMENT", "VIEWER"]).parse(op.role);
      }
    } else {
      await identity(db, actor, true);
      const [a] = (
        await db.query(
          "SELECT * FROM merchant_applications WHERE id=$1 FOR UPDATE",
          [app],
        )
      ).rows;
      ensure(
        a &&
          a.method === "ASSISTED" &&
          !a.applicant &&
          ["SUBMITTED", "UNDER_REVIEW"].includes(a.status),
      );
      email = a.owner_email;
    }
    if (op.action !== "invite") {
      const [old] = (
        await db.query(
          `UPDATE merchant_invites SET status='REVOKED',revoked_at=now() WHERE id=$1 AND (store_id=$2 OR application=$3) AND status='PENDING' RETURNING *`,
          [op.id, store, app],
        )
      ).rows;
      ensure(old, "stale");
      await audit(store, "invite.revoked", old.id);
      if (op.action === "revoke") return null;
      ensure(old.kind !== "TRANSFER" || old.issuer === actor);
      email = old.recipient;
      kind = old.kind;
      role = old.role;
    }
    ensure(z.email().safeParse(email).success, "email");
    const [limit] = (
      await db.query(
        `INSERT INTO rate_limits(key,hits,reset_at) VALUES($1,1,now()+interval '1 hour') ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN rate_limits.reset_at<now() THEN 1 ELSE rate_limits.hits+1 END,reset_at=CASE WHEN rate_limits.reset_at<now() THEN excluded.reset_at ELSE rate_limits.reset_at END RETURNING hits`,
        ["invite:" + actor],
      )
    ).rows;
    ensure(limit.hits <= 30, "limit");
    await db.query(
      "UPDATE merchant_invites SET status='EXPIRED' WHERE (store_id=$1 OR application=$2) AND status='PENDING' AND expires_at<=now()",
      [store, app],
    );
    const secret = randomBytes(32).toString("base64url");
    const [row] = (
      await db.query(
        `INSERT INTO merchant_invites(kind,application,store_id,recipient,role,digest,expires_at,issuer,authority_version)
 VALUES($1,$2,$3,$4,$5,$6,now()+interval '48 hours',$7,(SELECT updated_at FROM store_memberships WHERE store_id=$3 AND user_id=$7)) RETURNING id`,
        [kind, app, store, email, role, digest(secret), actor],
      )
    ).rows;
    await audit(store, "invite." + kind, row.id, { role, application: app });
    return { id: row.id, email, secret, kind };
  });
  if (!result) return;
  const delivered = await send(
    result.email,
    `Sign in with this verified email, then open this invitation within 48 hours.\nဤအီးမေးလ်ဖြင့် အကောင့်ဝင်ပြီး ၄၈ နာရီအတွင်း ဖိတ်စာကို ဖွင့်ပါ။\n${central()}/open-store?join=${result.id}#${result.secret}`,
  );
  await query("UPDATE merchant_invites SET delivery=$2 WHERE id=$1", [
    result.id,
    delivered ? "SENT" : "FAILED",
  ]);
  return delivered;
}
export async function accept(
  actor: string,
  secret: string,
  confirm: boolean,
  expectedId?: string,
) {
  ensure(confirm && secret.length === 43, "invalid");
  const result = await transaction(actor, async (db, audit) => {
    const u = await identity(db, actor);
    ensure(u.email_verified && u.email, "verify");
    const [hint] = (
      await db.query(
        "SELECT id,application,store_id FROM merchant_invites WHERE digest=$1",
        [digest(secret)],
      )
    ).rows;
    ensure(hint && (!expectedId || hint.id === expectedId), "invalid");
    if (hint.application)
      await db.query(
        "SELECT id FROM merchant_applications WHERE id=$1 FOR UPDATE",
        [hint.application],
      );
    else
      ensure(
        (
          await db.query(
            "SELECT id FROM stores WHERE id=$1 AND status='ACTIVE' FOR UPDATE",
            [hint.store_id],
          )
        ).rowCount,
      );
    const [i] = (
      await db.query(
        "SELECT *,expires_at>clock_timestamp() AS valid FROM merchant_invites WHERE digest=$1 FOR UPDATE",
        [digest(secret)],
      )
    ).rows;
    ensure(i && i.recipient === u.email.toLowerCase(), "recipient");
    ensure(
      i.status === "PENDING",
      i.status === "REVOKED"
        ? "revoked"
        : i.status === "EXPIRED"
          ? "expired"
          : "invalid",
    );
    ensure(i.valid, "expired");
    if (i.kind === "CLAIM") {
      ensure(
        (
          await db.query(
            "UPDATE merchant_applications SET applicant=$2,revision=revision+1,updated_at=now() WHERE id=$1 AND applicant IS NULL AND owner_email=$3 AND status IN ('SUBMITTED','UNDER_REVIEW')",
            [i.application, actor, i.recipient],
          )
        ).rowCount,
        "stale",
      );
    } else {
      const [issuer] = (
        await db.query(
          `SELECT u.email FROM store_memberships m JOIN users u ON u.id=m.user_id JOIN merchant_invites i ON i.id=$3 AND i.authority_version=m.updated_at
 WHERE m.store_id=$1 AND m.user_id=$2 AND m.status='ACTIVE' AND m.role='OWNER' AND NOT u.suspended AND u.deleted_at IS NULL`,
          [i.store_id, i.issuer, i.id],
        )
      ).rows;
      ensure(issuer && actor !== i.issuer, "stale");
      const [old] = (
        await db.query(
          "SELECT role,status FROM store_memberships WHERE store_id=$1 AND user_id=$2",
          [i.store_id, actor],
        )
      ).rows;
      ensure(
        !old ||
          old.status === "REVOKED" ||
          (i.kind === "TRANSFER" &&
            old.role !== "OWNER" &&
            old.status === "ACTIVE"),
        "member",
      );
      await membership(db, i.store_id, i.issuer, {
        user: actor,
        role: i.role,
        status: "ACTIVE",
      });
      if (i.kind === "TRANSFER") {
        await membership(db, i.store_id, i.issuer, {
          user: i.issuer,
          role: "MANAGER",
          status: "ACTIVE",
        });
        await audit(i.store_id, "ownership.transferred", i.id, {
          previous: i.issuer,
        });
        i.notify = issuer.email;
      }
    }
    await db.query(
      "UPDATE merchant_invites SET status='ACCEPTED',accepted_by=$2,accepted_at=now() WHERE id=$1",
      [i.id, actor],
    );
    await audit(i.store_id, "invite.accepted", i.id, {
      role: i.role,
      application: i.application,
    });
    return { notify: i.notify, application: i.application };
  });
  if (result.notify)
    await send(
      result.notify,
      "Ownership transferred. You are now a manager. ဆိုင်ပိုင်ရှင် ပြောင်းပြီးပါပြီ။ သင်သည် မန်နေဂျာ ဖြစ်ပါသည်။",
    );
  return result.application as string | null;
}
