// Reference planner for trusted registry snapshots. No signing or network access.
import { deepStrictEqual } from "node:assert/strict";

const templates = new Set([
  "boutique.v1",
  "catalog.v1",
  "luxe.v1",
  "market.v1",
]);
const check = (ok, field) => {
  if (!ok) throw new Error("Invalid " + field);
};

export function plan(registry, draft, previous) {
  const { shopId, applicationId, host } = registry;
  check(/^[a-z0-9_-]{1,64}$/.test(shopId), "shop");
  check(
    /^online\.zaysine\.shops\.[a-z][a-z0-9_]{0,62}$/.test(applicationId),
    "package",
  );
  check(
    /^[a-z][a-z0-9-]{0,61}[a-z0-9]\.(?:staging\.)?zaysine\.online$/.test(host) &&
      !["www", "api", "admin", "manage", "vpn", "build"].includes(
        host.split(".")[0],
      ),
    "host",
  );
  check(draft.host === host && draft.shopId === shopId, "store binding");
  check(
    typeof draft.name === "string" &&
      draft.name.trim() &&
      draft.name.length <= 48,
    "name",
  );
  for (const field of ["icon", "logo"])
    check(/^[a-f0-9]{64}$/.test(draft[field]), field);
  check(/^#[a-fA-F0-9]{6}$/.test(draft.primary), "primary");
  check(templates.has(draft.template), "template");
  const identity = { shopId, applicationId };
  if (previous)
    deepStrictEqual(previous.identity, identity, "App identity changed");
  const binary = { host, name: draft.name, icon: draft.icon, engine: 1 };
  const runtime = {
    primary: draft.primary,
    template: draft.template,
    logo: draft.logo,
  };
  const changed = (a, b) => Object.keys(a).some((k) => a[k] !== b?.[k]);
  const action = changed(binary, previous?.binary)
    ? "build"
    : changed(runtime, previous?.runtime)
      ? "publish-config"
      : "unchanged";
  return { action, identity, binary, runtime };
}
