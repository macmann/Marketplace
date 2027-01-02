import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { stagingOnly } from "../lib/staging";
import { issues } from "../lib/platform-checks";
import { pool, query } from "../lib/db";
import { ping } from "../lib/readiness";
import { studioEnvironment, registered } from "../lib/builds/environment";
import { operationalHealth } from "../lib/operations";
import { classify } from "../lib/commerce/host";
const e = process.env;
const config = process.argv.includes("--config-only");
type State =
  "passed" | "warning" | "missing" | "disabled" | "pending" | "failed";
const checks: { name: string; status: State; detail: string }[] = [];
const add = (name: string, status: State, detail: string) =>
  checks.push({ name, status, detail });
async function check(
  name: string,
  test: () => boolean | Promise<boolean>,
  help: string,
  fail: State = "missing",
) {
  try {
    if (await test()) {
      add(name, "passed", "OK");
      return;
    }
  } catch {}
  add(name, fail, help);
}
await check(
  "Node",
  () => process.versions.node.split(".")[0] === "24",
  "Use the Node 24 tools image",
);
await check(
  "staging isolation",
  () => {
    stagingOnly();
    return true;
  },
  "Check deployment environment, origins, secure cookies, database and Redis prefix",
);
const errors = issues();
add(
  "environment",
  errors.length ? "missing" : "passed",
  errors.join(", ") || "Required settings supplied",
);
await check(
  "tenant routing",
  () =>
    classify("goldenrose.staging.zaysine.online").kind === "STOREFRONT" &&
    classify("goldenrose.zaysine.online").kind === "UNKNOWN",
  "Set PLATFORM_ROOT_DOMAIN and enable white label",
);
await check(
  "commerce",
  () =>
    [
      "WHITE_LABEL",
      "CATALOGUE",
      "ORDER_MANAGEMENT",
      "CHECKOUT",
      "MARKETPLACE",
      "MARKETPLACE_CHECKOUT",
      "POS_LITE",
      "MOBILE_API",
      "MERCHANT_APP",
      "MARKET_ANALYTICS",
    ].every((k) => e[k + "_ENABLED"] === "true"),
  "Enable the staging commerce flags",
);
add(
  "public DNS and TLS",
  "pending",
  "Check wildcard DNS, SNI and ingress using staging smoke",
);
add(
  "media",
  e.S3_BUCKET ? "pending" : "warning",
  e.S3_BUCKET
    ? "Verify a private write and read with --storage"
    : "Use a backed up persistent uploads volume",
);
const ai = e.PRODUCT_IMPORTS_ENABLED === "true",
  bot =
    e.ORDER_TELEGRAM_ENABLED === "true" || e.TELEGRAM_INGEST_ENABLED === "true";
add(
  "encryption",
  Buffer.from(e.IMPORT_SECRET_KEY || "", "base64").length === 32
    ? "passed"
    : ai || bot
      ? "missing"
      : "disabled",
  "Use a separate 32-byte IMPORT_SECRET_KEY for provider operations",
);
add(
  "AI",
  ai ? "pending" : "disabled",
  "Verify encrypted provider settings, budget and test extraction separately",
);
add(
  "Telegram",
  bot ? "pending" : "disabled",
  "Verify webhook secret and approved test chat separately",
);
const hosted = e.STUDIO_HOSTED === "true";
if (hosted) {
  await check(
    "Android provider",
    () => studioEnvironment() === "staging.zaysine.online",
    "Check protected main, source SHA, token, private build storage and HTTPS",
  );
  await check(
    "preview signer",
    () => {
      const entries = JSON.parse(e.ANDROID_SIGNERS || "[]");
      if (
        e.FACTORY_ENABLED === "true" &&
        Array.isArray(entries) &&
        !entries.length
      )
        return true;
      return entries.some(
        (p: { app: string; package: string; profile: string }) =>
          p.profile === "MERCHANT_PREVIEW" &&
          !!registered(p.app, p.package, "MERCHANT_PREVIEW"),
      );
    },
    "Register an active unexpired staging preview certificate",
  );
} else
  add(
    "Android provider",
    "disabled",
    "Enable hosted builds only after provisioning",
  );
add(
  "artwork exchange",
  hosted ? "pending" : "disabled",
  "Verify bound private dispatch, completion and authenticated download",
);
add(
  "release signing",
  "pending",
  "Verify the separate offline profile and approved certificate on the signing host",
);
if (!config && !checks.some((c) => c.status === "missing")) {
  await check(
    "database",
    async () =>
      (await query("select current_database() as db"))[0].db ===
      "zaysine_staging",
    "Check database connection and identity",
    "failed",
  );
  await check(
    "migration checksums",
    async () => {
      const applied = new Map(
        (await query("select name,checksum from schema_migrations")).map(
          (r) => [r.name, r.checksum],
        ),
      );
      const dir = new URL("./migrations/", import.meta.url);
      const files = (await readdir(dir)).filter((n) =>
        /^\d+_[a-z0-9_]+\.sql$/.test(n),
      );
      for (const n of files)
        if (
          applied.get(n) !==
          createHash("sha256")
            .update(await readFile(new URL(n, dir)))
            .digest("hex")
        )
          return false;
      return applied.size === files.length && files.length > 0;
    },
    "Run migrations and check version drift",
    "failed",
  );
  await check(
    "Redis",
    ping,
    "Check REDIS_URL, credentials and network",
    "failed",
  );
  await check(
    "worker",
    async () => (await operationalHealth()).worker,
    "Start worker and wait for its heartbeat",
    "failed",
  );
  for (const name of hosted ? ["backup", "android"] : ["backup"])
    await check(
      name,
      async () =>
        !!(
          await query(
            "select 1 from service_heartbeats where name=$1 and last_seen>now()-$2::interval",
            [name, name === "backup" ? "26 hours" : "2 minutes"],
          )
        ).length,
      name === "backup"
        ? "Schedule encrypted backup and test restoration"
        : "Start protected verifier",
      name === "backup" ? "warning" : "failed",
    );
} else
  add(
    "runtime",
    "pending",
    "Run without --config-only after correcting configuration",
  );
await pool.end();
const exit = checks.some((c) => c.status === "missing")
  ? 2
  : checks.some((c) => c.status === "failed")
    ? 1
    : 0;
console.log(
  process.argv.includes("--json")
    ? JSON.stringify({ exit, checks })
    : checks
        .map((c) => c.status.toUpperCase() + "  " + c.name + " — " + c.detail)
        .join("\n"),
);
process.exitCode = exit;
