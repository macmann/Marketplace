import { redisSettings } from "./redis-config";
export type Environment = Record<string, string | undefined>;
export function issues(e: Environment = process.env) {
  const problems: string[] = [];
  const on = (key: string) => e[key] === "true";
  const local =
    e.PLATFORM_ROOT_DOMAIN === "localhost" && e.NODE_ENV !== "production";
  const origin = (v: string | undefined) => {
    try {
      const u = new URL(v!);
      return (
        u.origin === v &&
        ((local && ["localhost", "127.0.0.1"].includes(u.hostname)) ||
          (u.protocol === "https:" &&
            !/^(localhost|127\.|0\.|\[::1\])/.test(u.hostname)))
      );
    } catch {
      return false;
    }
  };
  if (!e.DATABASE_URL) problems.push("DATABASE_URL");
  try {
    redisSettings(e);
  } catch {
    problems.push("REDIS_URL / REDIS_KEY_PREFIX");
  }
  if (!origin(e.APP_URL) || (!local && e.COOKIE_SECURE !== "true"))
    problems.push("APP_URL / COOKIE_SECURE");
  if (on("MOBILE_API_ENABLED") && !origin(e.MOBILE_API_ORIGIN || e.APP_URL))
    problems.push("MOBILE_API_ORIGIN");
  const dependencies: Record<string, string[]> = {
    CATALOGUE_ENABLED: ["WHITE_LABEL_ENABLED"],
    CHECKOUT_ENABLED: ["CATALOGUE_ENABLED", "ORDER_MANAGEMENT_ENABLED"],
    MARKETPLACE_ENABLED: ["CATALOGUE_ENABLED"],
    MARKETPLACE_CHECKOUT_ENABLED: ["MARKETPLACE_ENABLED", "CHECKOUT_ENABLED"],
    ORDER_TELEGRAM_ENABLED: ["ORDER_MANAGEMENT_ENABLED"],
    POS_LITE_ENABLED: ["ORDER_MANAGEMENT_ENABLED"],
    MERCHANT_APP_ENABLED: ["MOBILE_API_ENABLED", "WHITE_LABEL_ENABLED"],
    TELEGRAM_INGEST_ENABLED: ["PRODUCT_IMPORTS_ENABLED"],
    PRODUCT_IMPORTS_ENABLED: ["CATALOGUE_ENABLED"],
    STUDIO_HOSTED: ["MOBILE_API_ENABLED", "WHITE_LABEL_ENABLED"],
  };
  for (const [key, needs] of Object.entries(dependencies)) {
    if (e[key] && !["true", "false"].includes(e[key]!)) problems.push(key);
    if (on(key))
      for (const other of needs)
        if (!on(other)) problems.push(key + " → " + other);
  }
  if (
    (on("PRODUCT_IMPORTS_ENABLED") || on("ORDER_TELEGRAM_ENABLED")) &&
    Buffer.from(e.IMPORT_SECRET_KEY ?? "", "base64").length !== 32
  )
    problems.push("IMPORT_SECRET_KEY");
  if (!local && on("IMPORT_SIMULATION")) problems.push("IMPORT_SIMULATION");
  if (
    e.S3_BUCKET &&
    (!e.S3_ACCESS_KEY_ID ||
      !e.S3_SECRET_ACCESS_KEY ||
      (e.S3_ENDPOINT && !origin(e.S3_ENDPOINT)))
  )
    problems.push("S3 credentials / endpoint");
  if (
    e.BUILD_STORAGE === "s3" &&
    (!e.BUILD_BUCKET ||
      !e.BUILD_ACCESS_KEY ||
      !e.BUILD_SECRET_KEY ||
      (e.BUILD_ENDPOINT && !origin(e.BUILD_ENDPOINT)) ||
      e.BUILD_BUCKET === e.S3_BUCKET)
  )
    problems.push("BUILD_BUCKET / credentials / endpoint");
  if (
    on("STUDIO_HOSTED") &&
    ((!e.ANDROID_SIGNERS && !on("FACTORY_ENABLED")) ||
      e.BUILD_REF !== "main" ||
      e.BUILD_STORAGE !== "s3" ||
      e.BUILD_PROVIDER !== "github" ||
      !e.BUILD_GITHUB_TOKEN ||
      !e.BUILD_COMMIT?.match(/^[0-9a-f]{40}$/))
  )
    problems.push("STUDIO_HOSTED / ANDROID_SIGNERS / GitHub");
  return problems;
}
