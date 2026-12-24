import sharp from "sharp";
import { z } from "zod";
import type { PoolClient } from "pg";
import { transaction, authorizeStore, permissions, type Store } from "./stores";

export function ensure(value: unknown, message = "denied"): asserts value {
  if (!value) throw Error(message);
}
const color = z.string().regex(/^#[0-9a-f]{6}$/);
const short = z.string().trim().max(100).default("");
export const profile = z.object({
  name: short,
  category: short,
  description: z.string().trim().max(500).default(""),
  phone: short,
  email: z.string().trim().max(254).default(""),
  region: short,
  township: short,
  address: z.string().trim().max(250).default(""),
  primary: color.default("#136652"),
  secondary: color.default("#edf5ef"),
  locale: z.enum(["en", "my"]).default("en"),
  mall: z.boolean().default(false),
  version: z.literal(1).default(1),
});
export type Profile = z.infer<typeof profile>;
export async function validate(db: PoolClient, p: Profile) {
  ensure(p.name && p.category, "required");
  ensure(!p.email || z.email().safeParse(p.email).success, "email");
  ensure(!p.phone || /^[+0-9 ()-]{6,25}$/.test(p.phone), "phone");
  if (p.region)
    ensure(
      (
        await db.query("SELECT FROM locations WHERE kind='REGION' AND id=$1", [
          p.region,
        ])
      ).rowCount,
      "region",
    );
  if (p.township)
    ensure(
      (
        await db.query(
          "SELECT FROM locations t JOIN locations d ON d.id=t.parent_id WHERE t.kind='TOWNSHIP' AND t.id=$1 AND (d.parent_id=$2 OR d.id=$2)",
          [p.township, p.region],
        )
      ).rowCount,
      "region",
    );
}
export async function logo(file: File) {
  ensure(file.size > 0 && file.size <= 5 * 1024 * 1024, "logo");
  try {
    const img = sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 16000000,
      failOn: "error",
    });
    const info = await img.metadata();
    ensure(
      ["png", "jpeg", "webp"].includes(info.format) &&
        info.width <= 5000 &&
        info.height <= 5000 &&
        (info.pages ?? 1) === 1,
    );
    return await img
      .rotate()
      .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 90 })
      .toBuffer();
  } catch {
    throw Error("logo");
  }
}
export function split(p: Profile) {
  const { name, description, locale, primary, ...info } = p;
  return info;
}
export function current(row: Record<string, unknown>) {
  return profile.parse({
    ...(row.public_info as object),
    name: row.display_name,
    description: row.description,
    primary: row.accent,
    locale: row.locale,
  });
}
export async function lockStore(
  db: PoolClient,
  s: Store,
  actor: string,
  owner = false,
) {
  const { m } = await authorizeStore(db, s, actor, true);
  ensure(
    permissions[m.role].includes(
      owner ? "store.members.manage" : "store.settings.update",
    ),
  );
  const [r] = (await db.query("SELECT * FROM stores WHERE id=$1", [s.id])).rows;
  return r;
}
export function updateProfile(
  actor: string,
  s: Store,
  revision: number,
  input: unknown,
  image?: Buffer | null,
) {
  return transaction(actor, async (db, audit) => {
    const r = await lockStore(db, s, actor);
    ensure(r.brand_revision === revision, "stale");
    const p = profile.parse(input);
    await validate(
      db,
      !p.category && !r.public_info.category ? { ...p, category: "Legacy" } : p,
    );
    await db.query(
      "INSERT INTO store_brand_history(store_id,revision,profile,logo) VALUES($1,$2,$3,$4)",
      [s.id, revision, current(r), r.logo],
    );
    await db.query(
      `UPDATE stores SET display_name=$2,description=$3,locale=$4,accent=$5,public_info=$6,logo=$7,brand_revision=brand_revision+1,updated_at=now() WHERE id=$1`,
      [
        s.id,
        p.name,
        p.description,
        p.locale,
        p.primary,
        split(p),
        image === undefined ? r.logo : image,
      ],
    );
    await audit(s.id, "brand", s.id, { revision: revision + 1 });
  });
}
export function editMember(
  actor: string,
  s: Store,
  id: string,
  role: string,
  status: string,
) {
  return transaction(actor, async (db, audit) => {
    await lockStore(db, s, actor, true);
    ensure(
      ["MANAGER", "STAFF", "FULFILMENT", "VIEWER"].includes(role) &&
        ["ACTIVE", "SUSPENDED", "REVOKED"].includes(status),
    );
    const result = await db.query(
      `UPDATE store_memberships SET role=$3,status=$4,updated_at=now(),revoked_at=CASE WHEN $4='REVOKED' THEN now() END WHERE id=$1 AND store_id=$2 AND role<>'OWNER' AND status<>'REVOKED'`,
      [id, s.id, role, status],
    );
    ensure(result.rowCount, "stale");
    await audit(s.id, "membership", id, { role, status });
  });
}
