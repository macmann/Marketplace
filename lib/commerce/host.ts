const reserved = new Set(
  "www admin api app auth accounts manage merchant merchants dashboard static assets cdn media images uploads mail smtp support help status dev test staging build builder internal system root vpn localhost".split(
    " ",
  ),
);
const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
export function normalize(raw: string) {
  if (!/^[a-zA-Z0-9.:-]+$/.test(raw)) return null;
  const [name, port, ...extra] = raw.split(":");
  if (
    extra.length ||
    (port !== undefined &&
      (!/^\d{1,5}$/.test(port) || +port < 1 || +port > 65535))
  )
    return null;
  const host = name.toLowerCase().replace(/\.$/, "");
  return host.length <= 253 && host.split(".").every((x) => label.test(x))
    ? host
    : null;
}
export function config() {
  const enabled = process.env.WHITE_LABEL_ENABLED ?? "false";
  const root = process.env.PLATFORM_ROOT_DOMAIN ?? "zaysine.online";
  if (
    !["true", "false"].includes(enabled) ||
    normalize(root) !== root ||
    root.includes(":") ||
    root.length > 249 ||
    (!root.includes(".") && root !== "localhost")
  )
    throw Error("Invalid WHITE_LABEL_ENABLED or PLATFORM_ROOT_DOMAIN");
  return { root, enabled: enabled === "true" };
}
export function domain(slug: string) {
  const host = slug + "." + config().root;
  if (!label.test(slug) || reserved.has(slug) || normalize(host) !== host)
    throw Error("Unavailable label");
  return host;
}
export function classify(raw: string) {
  const { root, enabled } = config();
  const hostname = normalize(raw);
  if (hostname) {
    if ([root, "www." + root, "localhost", "127.0.0.1"].includes(hostname))
      return { kind: "MARKETPLACE" } as const;
    const [slug, ...rest] = hostname.split(".");
    if (rest.join(".") === root) {
      if (enabled && !reserved.has(slug))
        return { kind: "STOREFRONT", hostname } as const;
    } else if (
      !hostname.endsWith("." + root) &&
      (!enabled ||
        hostname ===
          new URL(process.env.APP_URL || "http://localhost").hostname)
    )
      return { kind: "MARKETPLACE" } as const;
  }
  return { kind: "UNKNOWN" } as const;
}
