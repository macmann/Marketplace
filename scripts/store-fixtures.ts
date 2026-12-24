import { pool, query } from "../lib/db";
import { hash } from "bcryptjs";
import { administer, manage, resolve } from "../lib/commerce/stores";
import { developmentOnly } from "../lib/commerce/development";
developmentOnly();
const password = process.env.FIXTURE_PASSWORD;
if (!password || password.length < 14)
  throw Error("Set a temporary FIXTURE_PASSWORD (14+ characters)");
try {
  const digest = await hash(password, 12);
  const ids: Record<string, string> = {};
  for (const name of [
    "operator",
    "xyz",
    "abc",
    "staff",
    "manager",
    "ordinary",
    "paused",
    "viewer",
    "moderator",
    "fulfilment",
  ]) {
    const email = name + "@wl.invalid";
    const [user] = await query(
      "INSERT INTO users(name,email,password_hash,role,email_verified) VALUES($1,$2,$3,$4,true) ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash,email_verified=true RETURNING id",
      [
        name,
        email,
        digest,
        name === "operator"
          ? "ADMIN"
          : name === "moderator"
            ? "MODERATOR"
            : "USER",
      ],
    );
    ids[name] = user.id;
  }
  for (const [slug, name, description, accent, locale] of [
    [
      "xyz",
      "XYZ Fashion",
      "Everyday clothing and accessories from Yangon.",
      "#953c60",
      "en",
    ],
    [
      "abc",
      "ABC Electronics",
      "လျှပ်စစ်ပစ္စည်းများနှင့် ဆက်စပ်ပစ္စည်းများ",
      "#16558a",
      "my",
    ],
  ]) {
    if (!(await query("SELECT 1 FROM stores WHERE slug=$1", [slug])).length)
      await administer(ids.operator, {
        action: "create",
        slug,
        name,
        owner: ids[slug],
      });
    if (
      (
        await query("SELECT 1 FROM stores WHERE slug=$1 AND status='DRAFT'", [
          slug,
        ])
      ).length
    )
      await administer(ids.operator, { action: "ACTIVE", slug });
    const store = await resolve(slug + ".localhost");
    if (!store) throw Error("Fixture store unavailable");
    if (
      store.description !== description ||
      store.locale !== locale ||
      store.accent !== accent
    )
      await manage(store, ids[slug], {
        action: "settings",
        description,
        accent,
        locale,
      });
    for (const [key, role] of [
      ["manager", "MANAGER"],
      ["staff", "STAFF"],
      ["paused", "STAFF"],
      ["viewer", "VIEWER"],
      ["fulfilment", "FULFILMENT"],
    ] as const) {
      if (slug === "abc" && key !== "manager") continue;
      if (
        !(
          await query(
            "SELECT 1 FROM store_memberships WHERE store_id=$1 AND user_id=$2",
            [store.id, ids[key]],
          )
        ).length
      )
        await manage(store, ids[slug], {
          action: "member",
          member: {
            user: ids[key],
            role,
            status: key === "paused" ? "SUSPENDED" : "ACTIVE",
          },
        });
    }
  }
} finally {
  await pool.end();
}
