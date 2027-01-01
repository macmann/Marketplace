import { z } from "zod";
import { developmentOnly } from "../commerce/development";
import { signing, profiles } from "./signing";
import { storage } from "./storage";
export const hosted = () => process.env.STUDIO_HOSTED === "true";
export function studioEnvironment() {
  if (!hosted()) {
    developmentOnly();
    return "localhost";
  }
  const e = process.env;
  const root =
    e.DEPLOYMENT_ENV === "staging"
      ? "staging.zaysine.online"
      : "zaysine.online";
  if (
    e.PLATFORM_ROOT_DOMAIN !== root ||
    e.WHITE_LABEL_ENABLED !== "true" ||
    e.APP_URL !== "https://" + root ||
    e.MOBILE_API_ORIGIN !== e.APP_URL ||
    e.COOKIE_SECURE !== "true" ||
    e.BUILD_PROVIDER !== "github" ||
    e.BUILD_REF !== "main" ||
    !e.BUILD_GITHUB_TOKEN ||
    !e.BUILD_COMMIT?.match(/^[a-f0-9]{40}$/) ||
    e.BUILD_FIXTURES_ONLY === "true" ||
    e.BUILD_STORAGE !== "s3" ||
    (e.BUILD_ENDPOINT && !e.BUILD_ENDPOINT.startsWith("https://"))
  )
    throw Error("Hosted Studio configuration incomplete");
  storage();
  return e.PLATFORM_ROOT_DOMAIN;
}
// A protected deployment setting holds public metadata only. One entry per app and purpose.
export function registered(
  app: string,
  pkg: string,
  purpose: (typeof profiles)[number],
  raw = process.env.ANDROID_SIGNERS,
) {
  const entries = z
    .array(
      z.strictObject({
        app: z.uuid(),
        package: z.string(),
        profile: z.enum(profiles),
        certificate: z.string().regex(/^[a-f0-9]{64}$/),
        expires: z.iso.datetime(),
        state: z.enum(["ACTIVE", "RETIRED", "REVOKED"]),
      }),
    )
    .parse(JSON.parse(raw ?? "[]"));
  const matches = entries.filter((x) => x.app === app && x.profile === purpose);
  const p = matches[0];
  if (
    matches.length !== 1 ||
    p.package !== pkg ||
    p.state !== "ACTIVE" ||
    Date.parse(p.expires) <= Date.now() ||
    entries.some((x) => x !== p && x.certificate === p.certificate)
  )
    throw Error("Signing registration unavailable");
  return p;
}
export function applicationSigner(app: string, pkg: string) {
  if (!hosted()) return signing();
  const { certificate } = registered(app, pkg, "MERCHANT_PREVIEW");
  return { profile: "MERCHANT_PREVIEW" as const, certificate };
}
