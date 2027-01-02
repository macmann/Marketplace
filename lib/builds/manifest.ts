import { createHash } from "node:crypto";
import { z } from "zod";
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";
import { plan } from "../../tools/native-builder/plan.mjs";
import { templateKeys } from "../mobile/contracts";

export const sha = (data: Buffer | string) =>
  createHash("sha256").update(data).digest("hex");
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const positive = z.int().positive();
export const version = z.string().regex(/^\d{1,5}\.\d{1,5}\.\d{1,5}$/);
export const outputs = z
  .array(z.enum(["APK", "AAB"]))
  .min(1)
  .max(2)
  .refine((a) => new Set(a).size === a.length);
export const schema = z.strictObject({
  schemaVersion: z.literal(1),
  buildId: z.uuid(),
  appId: z.uuid(),
  storeId: z.uuid(),
  package: z.string(),
  installation: z.string(),
  domain: z.string(),
  origin: z
    .enum(["https://zaysine.online", "https://staging.zaysine.online"])
    .optional(),
  slug: z.string(),
  name: z
    .string()
    .min(1)
    .max(48)
    .regex(/^[\p{L}\p{M}\p{N} .&'_-]+$/u),
  engine: z.literal("2.0.0"),
  source: z.string().regex(/^[a-f0-9]{40}$/),
  profile: z.literal("DEVELOPMENT"),
  channel: z.literal("PREVIEW"),
  signing: z
    .strictObject({
      managed: z.literal(true).optional(),
      profile: z.enum(["PERSISTENT_DEVELOPMENT", "MERCHANT_PREVIEW"]),
      certificate: z.string().regex(/^[0-9a-f]{64}$/),
    })
    .optional(),
  versionCode: positive.max(2100000000),
  versionName: version,
  outputs,
  icon: z.string().regex(/^[a-f0-9]{64}$/),
  background: color.optional(),
  splash: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
  primary: color,
  secondary: color,
  locale: z.enum(["en", "my"]),
  template: z.enum(templateKeys),
  revision: positive,
  brandingRevision: positive,
});
export type Manifest = z.infer<typeof schema>;
export function validate(raw: unknown, approved: string) {
  const m = schema.parse(raw);
  if (
    m.source !== approved ||
    (m.signing?.managed && !m.origin) ||
    (m.origin && m.signing?.profile !== "MERCHANT_PREVIEW") ||
    m.package !== "online.zaysine.shops." + m.slug ||
    m.installation !== m.package + ".preview" ||
    m.domain !==
      m.slug +
        (m.origin === "https://staging.zaysine.online"
          ? ".staging.zaysine.online"
          : ".zaysine.online")
  )
    throw Error("Binding mismatch");
  const binding = { shopId: m.storeId, host: m.domain };
  plan(
    { ...binding, applicationId: m.package },
    { ...binding, ...m, logo: m.icon },
    undefined,
  );
  return m;
}
const native = [
  "appId",
  "storeId",
  "package",
  "installation",
  "domain",
  "origin",
  "name",
  "engine",
  "source",
  "profile",
  "signing",
  "channel",
  "icon",
  "splash",
  "background",
  "versionName",
] as const;
export function fingerprint(m: Manifest) {
  return sha(JSON.stringify(native.map((k) => m[k])));
}
export function decision(m: Manifest, old?: Manifest) {
  const changedFields = [
    ...native,
    "primary",
    "secondary",
    "locale",
    "template",
    "revision",
    "brandingRevision",
  ].filter(
    (k) =>
      JSON.stringify(m[k as keyof Manifest]) !==
      JSON.stringify(old?.[k as keyof Manifest]),
  );
  const current = old && fingerprint(old),
    proposed = fingerprint(m);
  const action =
    old &&
    changedFields.some((k) => ["appId", "storeId", "package"].includes(k))
      ? "IDENTITY_CHANGE_REQUIRES_REVIEW"
      : current !== proposed
        ? "REBUILD_REQUIRED"
        : changedFields.length
          ? "PUBLISH_CONFIGURATION"
          : "NO_CHANGE";
  return { action, changedFields, current, proposed, requiredInputs: native };
}
export async function generate(
  raw: unknown,
  approved: string,
  bytes: Buffer,
  dir: string,
  splash?: Buffer,
) {
  const m = validate(raw, approved);
  if (bytes.length > 2000000 || sha(bytes) !== m.icon)
    throw Error("Invalid asset");
  const img = sharp(bytes, { limitInputPixels: 4096 ** 2 });
  const info = await img.metadata();
  if (
    !["png", "webp", "jpeg"].includes(info.format) ||
    (info.pages && info.pages > 1) ||
    Math.min(info.width, info.height) < 96
  )
    throw Error("Invalid image");
  for (const [density, scale] of Object.entries({
    mdpi: 1,
    hdpi: 1.5,
    xhdpi: 2,
    xxhdpi: 3,
    xxxhdpi: 4,
  })) {
    const out = dir + "/res/drawable-" + density;
    await mkdir(out, { recursive: true });
    const legacy = dir + "/res/mipmap-" + density;
    await mkdir(legacy, { recursive: true });
    await img
      .clone()
      .resize(48 * scale, 48 * scale, {
        fit: "contain",
        background: m.background ?? m.primary,
      })
      .flatten({ background: m.background ?? m.primary })
      .png()
      .toFile(legacy + "/launcher.png");
    const side = 60 * scale,
      pad = 24 * scale,
      background = "#00000000";
    await img
      .clone()
      .resize(side, side, { fit: "contain", background })
      .extend({ top: pad, bottom: pad, left: pad, right: pad, background })
      .png()
      .toFile(out + "/mark.png");
  }
  // Android 13 uses alpha as the themed icon mask.
  await mkdir(dir + "/res/mipmap-anydpi-v33", { recursive: true });
  await writeFile(
    dir + "/res/mipmap-anydpi-v33/launcher.xml",
    '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/brand"/><foreground android:drawable="@drawable/mark"/><monochrome android:drawable="@drawable/mono"/></adaptive-icon>',
  );
  await sharp(dir + "/res/drawable-xxxhdpi/mark.png")
    .ensureAlpha()
    .extractChannel("alpha")
    .png()
    .toBuffer()
    .then(async (mask) => {
      await sharp({
        create: { width: 432, height: 432, channels: 3, background: "white" },
      })
        .joinChannel(mask)
        .png()
        .toFile(dir + "/res/drawable-xxxhdpi/mono.png");
    });
  if (m.splash) {
    if (!splash || sha(splash) !== m.splash || splash.length > 2000000)
      throw Error("Invalid splash");
    await mkdir(dir + "/res/drawable-xxxhdpi", { recursive: true });
    await sharp(splash, { limitInputPixels: 4096 ** 2 })
      .resize(288, 288, { fit: "contain", background: "#00000000" })
      .extend({
        top: 72,
        bottom: 72,
        left: 72,
        right: 72,
        background: "#00000000",
      })
      .png()
      .toFile(dir + "/res/drawable-xxxhdpi/startup.png");
  }
  await mkdir(dir + "/res/values", { recursive: true });
  await writeFile(
    dir + "/res/values/app.xml",
    '<resources><string name="app_name">"' +
      m.name.replaceAll("&", "&amp;") +
      '"</string></resources>',
  );
  if (m.splash)
    await writeFile(
      dir + "/res/values/splash.xml",
      '<resources><style name="Launch" parent="Theme.SplashScreen"><item name="windowSplashScreenBackground">@color/brand</item><item name="windowSplashScreenAnimatedIcon">@drawable/startup</item><item name="postSplashScreenTheme">@android:style/Theme.Material.Light.NoActionBar</item></style></resources>',
    );
  await writeFile(dir + "/manifest.json", JSON.stringify(m));
}

// Use a geometric mark if the machine lacks fonts for a merchant's script.
export async function monogram(name: string) {
  const first = name.trim()[0]?.toUpperCase();
  const symbol = /^[A-Z]$/.test(first)
    ? '<text x="128" y="188" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="168" fill="white">' +
      first +
      "</text>"
    : '<path fill="white" d="M128 8L248 128 128 248 8 128Z"/>';
  return sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">' +
        symbol +
        "</svg>",
    ),
  )
    .png()
    .toBuffer();
}
