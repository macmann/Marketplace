export const stagingHost = "staging.zaysine.online";
export function stagingOnly(e: NodeJS.ProcessEnv = process.env) {
  const url = "https://" + stagingHost;
  if (
    e.DEPLOYMENT_ENV !== "staging" ||
    e.APP_URL !== url ||
    e.MOBILE_API_ORIGIN !== url ||
    e.COOKIE_SECURE !== "true" ||
    e.PLATFORM_ROOT_DOMAIN !== stagingHost ||
    e.REDIS_KEY_PREFIX !== "zaysine-staging" ||
    new URL(e.DATABASE_URL!).pathname !== "/zaysine_staging"
  )
    throw Error("Staging environment required");
}
