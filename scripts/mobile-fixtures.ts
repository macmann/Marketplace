import { pool, query } from "../lib/db";
import { developmentOnly } from "../lib/commerce/development";
import { operate } from "../lib/mobile/operator";
developmentOnly();
try {
  const [actor] = await query(
    "SELECT id FROM users WHERE email='operator@wl.invalid' AND role='ADMIN'",
  );
  const fixtures = [
    ["xyz", "ANDROID", "boutique.v1", "ACTIVE"],
    ["abc", "ANDROID", "catalog.v1", "ACTIVE"],
    ["merchant", "ANDROID", "boutique.v1", "ACTIVE"],
    ["xyz", "IOS", "boutique.v1", "ACTIVE"],
    ["xyz", "ANDROID", "boutique.v1", "PREVIEW"],
    ["paused", "ANDROID", "boutique.v1", "SUSPENDED"],
    ["retired", "ANDROID", "boutique.v1", "RETIRED"],
    ["fallback", "ANDROID", "catalog.v1", "ACTIVE"],
  ] as const;
  for (const [index, [slug, platform, template, state]] of fixtures.entries()) {
    const id = "00000003-0000-4000-8000-" + String(index + 1).padStart(12, "0");
    const merchant = slug === "merchant",
      preview = state === "PREVIEW";
    const [store] = await query(
      "SELECT id,display_name FROM stores WHERE slug=$1",
      [slug === "abc" ? "abc" : "xyz"],
    );
    const identifier =
      "online.zaysine." +
      (merchant ? "merchant" : "shops." + slug) +
      (preview ? ".preview" : "");
    const [old] = await query("SELECT * FROM mobile_applications WHERE id=$1", [
      id,
    ]);
    if (old) {
      if (
        old.identifier !== identifier ||
        old.platform !== platform ||
        old.store_id !== (merchant ? null : store.id)
      )
        throw Error("Fixture collision");
      console.log(identifier, platform, id);
      continue;
    }
    const act = (action: string, data: object = {}) =>
      operate(actor.id, { id, action, ...data });
    await operate(
      actor.id,
      {
        action: "register",
        name: merchant ? "ZaySine Merchant" : store.display_name,
        identifier,
        platform,
        channel: preview ? "PREVIEW" : "PRODUCTION",
        audience: merchant ? "MERCHANT" : "CUSTOMER",
        storeId: merchant ? undefined : store.id,
      },
      id,
    );
    await act("builds", { minimum: 2, latest: 10 });
    for (const value of slug === "fallback"
      ? ["boutique.v1", template]
      : [template]) {
      const draft = await act("draft", { template: value });
      if ("revision" in draft)
        await act("publish", { revision: draft.revision });
    }
    await act("status", { status: "ACTIVE" });
    if (state === "RETIRED" || state === "SUSPENDED")
      await act("status", { status: state });
    console.log(identifier, platform, id);
  }
} finally {
  await pool.end();
}
