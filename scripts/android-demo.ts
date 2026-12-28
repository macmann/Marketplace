import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { developmentOnly } from "../lib/commerce/development";
import { administer } from "../lib/commerce/stores";
import { pool, query } from "../lib/db";
import { operate } from "../lib/mobile/operator";
import { operateBuild } from "../lib/builds/service";
developmentOnly();
const update = process.argv.includes("--update");
try {
  const [actor] = await query(
    "SELECT id FROM users WHERE email='operator@wl.invalid' AND role='ADMIN'",
  );
  for (const [
    slug,
    name,
    storeName,
    primary,
    secondary,
    locale,
    template,
    mark,
  ] of [
    [
      "goldenrose",
      "Golden Rose",
      "Golden Rose Fashion",
      "#b76e79",
      "#FFF5F5",
      "my",
      "boutique.v1",
      update
        ? "M48 4L92 48 48 92 4 48Z"
        : "M48 90Q0 68 8 20L30 32 48 4 66 32 88 20Q96 68 48 90Z",
    ],
    [
      "novatech",
      "Nova Tech",
      "Nova Tech",
      "#164e89",
      "#e3f2ff",
      "en",
      "catalog.v1",
      "M8 88V8H30L64 52V8H88V88H66L32 44V88Z",
    ],
  ]) {
    if (update && slug !== "goldenrose") continue;
    const logo = await sharp(
      Buffer.from(
        '<svg width="384" height="384" viewBox="0 0 96 96"><path fill="white" d="' +
          mark +
          '"/></svg>',
      ),
    )
      .webp({ lossless: true })
      .toBuffer();
    if (!(await query("SELECT 1 FROM stores WHERE slug=$1", [slug])).length) {
      await administer(actor.id, {
        action: "create",
        slug,
        name: storeName,
        owner: actor.id,
      });
      await administer(actor.id, { action: "ACTIVE", slug });
    }
    const [store] = await query(
      "UPDATE stores SET accent=$2,locale=$3,logo=$4,public_info=public_info||jsonb_build_object('secondary',$5::text),brand_revision=brand_revision+1 WHERE slug=$1 RETURNING id",
      [slug, primary, locale, logo, secondary.toLowerCase()],
    );
    const identifier = "online.zaysine.shops." + slug;
    let [app] = await query(
      "SELECT id FROM mobile_applications WHERE platform='ANDROID' AND identifier=$1 AND store_id=$2",
      [identifier, store.id],
    );
    if (!app) {
      app = { id: randomUUID() };
      await operate(
        actor.id,
        {
          action: "register",
          audience: "CUSTOMER",
          platform: "ANDROID",
          channel: "PRODUCTION",
          identifier,
          name,
          storeId: store.id,
        },
        app.id,
      );
    }
    const draft = await operate(actor.id, {
      action: "draft",
      id: app.id,
      template,
    });
    if (!("revision" in draft)) throw Error();
    await operate(actor.id, {
      action: "publish",
      id: app.id,
      revision: draft.revision,
    });
    await operate(actor.id, { action: "status", id: app.id, status: "ACTIVE" });
    const spec = {
      app: app.id,
      versionName: "1.0.0",
      secondary,
      outputs: update ? ["APK"] : ["APK", "AAB"],
    };
    console.log(await operateBuild(actor.id, { action: "plan", ...spec }));
    console.log(
      await operateBuild(actor.id, {
        action: "request",
        ...spec,
        key: randomUUID(),
      }),
    );
  }
} finally {
  await pool.end();
}
