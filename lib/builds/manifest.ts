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
  versionCode: positive.max(2100000000),
  versionName: version,
  outputs,
  icon: z.string().regex(/^[a-f0-9]{64}$/),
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
    m.package !== "online.zaysine.shops." + m.slug ||
    m.installation !== m.package + ".preview" ||
    m.domain !== m.slug + ".zaysine.online"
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
  "name",
  "engine",
  "source",
  "profile",
  "channel",
  "icon",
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
  ].filter((k) => m[k as keyof Manifest] !== old?.[k as keyof Manifest]);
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
  await mkdir(dir + "/res/values", { recursive: true });
  await writeFile(
    dir + "/res/values/app.xml",
    '<resources><string name="app_name">"' +
      m.name.replaceAll("&", "&amp;") +
      '"</string></resources>',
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
