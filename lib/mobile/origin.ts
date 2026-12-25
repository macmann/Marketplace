import { config, normalize } from "../commerce/host";
export const enabled = () =>
  config().enabled && process.env.MOBILE_API_ENABLED === "true";
export function apiOrigin() {
  const { root } = config();
  const url = new URL(
    process.env.MOBILE_API_ORIGIN || process.env.APP_URL || "https://" + root,
  );
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    !normalize(url.host) ||
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" && root === "localhost")) ||
    (url.hostname.endsWith("." + root) &&
      !["www." + root, "api." + root].includes(url.hostname))
  )
    throw Error("Invalid mobile API origin");
  return url;
}
export function matchesHost(host: string | null) {
  const url = apiOrigin();
  return (
    !!host &&
    normalize(host) === url.hostname &&
    (host.split(":")[1] || (url.protocol === "https:" ? "443" : "80")) ===
      (url.port || (url.protocol === "https:" ? "443" : "80"))
  );
}
