import { initialTransform } from "../lib/studio/design";
import { studio } from "../lib/studio/service";
import { administer } from "../lib/commerce/stores";
import { browserFixture } from "./factory-browser";
import { query, pool } from "../lib/db";
import { create, control, redeem } from "../lib/factory/service";
import { advance } from "../lib/factory/worker";
import { accept } from "../lib/commerce/invitations";
import { download } from "../lib/builds/storage";
import { sha } from "../lib/builds/manifest";
import { CreateBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { randomUUID, randomBytes } from "node:crypto";
import { mkdtemp, writeFile, readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { setTimeout as delay } from "node:timers/promises";
import { rotate, checkVault } from "../lib/factory/vault";
const e = process.env;
assert(
  e.GITHUB_ACTIONS === "true" &&
    e.BUILD_GITHUB_TOKEN === "fixture" &&
    e.DATABASE_URL === "postgres://postgres@127.0.0.1:5494/zaysine_staging" &&
    e.BUILD_ENDPOINT === "https://127.0.0.1:9000",
);
const tmp = e.RUNNER_TEMP!,
  out = tmp + "/evidence";
const [admin] = await query(
  "select id from users where email='operator@staging.invalid'",
);
const [buyer] = await query(
  "select id from users where email='buyer@staging.invalid'",
);
const [merchant] = await query(
  "select id from mobile_applications where identifier='online.zaysine.merchant'",
);
const spec = {
  name: "River Fashion",
  display: "River Fashion",
  locale: "en",
  template: "boutique.v1",
  category: "fashion",
  email: "buyer@staging.invalid",
  primary: "#136652",
  secondary: "#edf5ef",
  mall: false,
  pickup: true,
  existing: false,
};
async function onboard(slug: string) {
  const key = randomUUID(),
    input = { ...spec, slug };
  const [one, two] = await Promise.all([
    create(admin.id, key, input),
    create(admin.id, key, input),
  ]);
  const link = one.link || two.link;
  assert(link);
  const secret = link.split("#")[1];
  await assert.rejects(accept(admin.id, secret, true));
  await accept(buyer.id, secret, true);
  await assert.rejects(accept(buyer.id, secret, true));
  return key;
}
async function task(
  script: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  expected = 0,
) {
  const p = spawn(
    process.execPath,
    ["--import", "tsx", "scripts/" + script + ".ts", ...args],
    { env, stdio: "inherit" },
  );
  assert.equal(await new Promise((resolve) => p.on("exit", resolve)), expected);
}
const { privateKey, publicKey } = await generateKeyPair("RS256");
e.FACTORY_KEY_FILE = tmp + "/root";
await writeFile(e.FACTORY_KEY_FILE, randomBytes(32), { mode: 0o600 });
const server = spawn(
  process.execPath,
  [
    "--require",
    process.cwd() + "/tests/runner-jwks.cjs",
    ".next/standalone/server.js",
  ],
  {
    stdio: "inherit",
    env: {
      ...e,
      FACTORY_KEY_FILE: undefined,
      FIXTURE_JWK: JSON.stringify(await exportJWK(publicKey)),
      HOSTNAME: "127.0.0.1",
      PORT: "3215",
    },
  },
);
let browser: Awaited<ReturnType<typeof browserFixture>> | undefined;
try {
  const client = new S3Client({
    endpoint: e.BUILD_ENDPOINT,
    region: e.BUILD_REGION,
    forcePathStyle: true,
    credentials: {
      accessKeyId: e.BUILD_ACCESS_KEY!,
      secretAccessKey: e.BUILD_SECRET_KEY!,
    },
  });
  await client.send(new CreateBucketCommand({ Bucket: e.BUILD_BUCKET }));
  await writeFile(tmp + "/merchant-id", merchant.id);
  await delay(1000);
  const certs = new Set();
  for (const [attempt, slug] of [
    "riverfashion",
    "lakebeauty",
    "lakebeauty",
    "sunmobile",
    "riverfashion",
  ].entries()) {
    const start = Date.now(),
      index = attempt > 1 ? attempt - 1 : attempt;
    if (index === 2) {
      // Exercise a failed compile and a new idempotent request before real compilation.
      const job = await onboard(slug);
      for (let i = 0; i < 4; i++) await advance();
      const [queued] = await query(
        "select build from factory_jobs where id=$1",
        [job],
      );
      await query("UPDATE android_builds SET status='RUNNING' WHERE id=$1", [
        queued.build,
      ]);
      await query(
        "UPDATE android_builds SET status='FAILED',failure='COMPILE' WHERE id=$1",
        [queued.build],
      );
      await advance();
      await control(admin.id, job, "retry");
      await assert.rejects(control(admin.id, job, "retry"));
    } else if (index === 3) {
      const [j] = await query("SELECT id FROM factory_jobs WHERE slug=$1", [
        slug,
      ]);
      const [shop] = await query(
        "SELECT store,app FROM factory_jobs WHERE id=$1",
        [j.id],
      );
      await studio(admin.id, { action: "start", store: shop.store });
      const [project] = await query(
        "SELECT id,design,revision FROM studio_projects WHERE app=$1",
        [shop.app],
      );
      const edit = async (patch: object, expected: string) => {
        Object.assign(project.design, patch);
        const base = { id: project.id, revision: project.revision };
        await studio(admin.id, {
          ...base,
          action: "save",
          step: 3,
          design: project.design,
        });
        base.revision = ++project.revision;
        const plan = await studio(admin.id, {
          ...base,
          action: "plan",
          outputs: ["APK", "AAB"],
        });
        assert.equal(Reflect.get(plan as object, "action"), expected);
        await studio(admin.id, { ...base, action: "publish" });
      };
      await edit({ secondary: "#e4f2ef" }, "PUBLISH_CONFIGURATION");
      assert.equal(
        (await query("SELECT id FROM android_builds WHERE app=$1", [shop.app]))
          .length,
        1,
      );
      assert(project.design.launcher);
      const artwork = await studio(admin.id, {
        action: "derive",
        id: project.id,
        revision: project.revision,
        source: project.design.launcher,
        edit: { ...initialTransform, padding: 22, background: "#136652" },
      });
      const launcher = Reflect.get(artwork as object, "launcher");
      assert(launcher && launcher !== project.design.launcher);
      await edit({ launcher }, "REBUILD_REQUIRED");
      console.log(
        "Published runtime colour, then requested replacement Studio launcher",
      );
      await control(admin.id, j.id, "rebuild");
    } else if (index === 0) {
      browser = await browserFixture(admin.id, buyer.id, out);
      await browser.start();
    } else if (attempt !== 2) await onboard(slug);
    for (let i = 0; i < 5; i++) await advance();
    const [j] = await query(
      "SELECT id,app,state,build,failure FROM factory_jobs WHERE slug=$1",
      [slug],
    );
    assert.equal(j.state, "BUILDING", j.failure);
    if (index === 0 || index === 3) {
      const [art] = await query(
        "SELECT j.logo,b.asset FROM factory_jobs j JOIN android_builds b ON b.id=j.build WHERE j.id=$1",
        [j.id],
      );
      assert(art.logo?.length, "Browser logo was not persisted");
      assert.equal(sha(art.logo) === sha(art.asset), index === 0);
      console.log(
        index === 0
          ? "Initial launcher matches uploaded logo"
          : "Update contains a distinct launcher",
      );
    }
    const id = j.build,
      run = 1234 + attempt;
    await query("UPDATE android_builds SET status='RUNNING' WHERE id=$1", [id]);
    await query("INSERT INTO android_runs(build,run_id) VALUES($1,$2)", [
      id,
      run,
    ]);
    const ref = "refs/heads/main",
      repository = "macmann/Marketplace";
    const token = await new SignJWT({
      repository,
      event_name: "workflow_dispatch",
      environment: "factory-preview",
      sha: e.BUILD_COMMIT,
      workflow_sha: e.BUILD_COMMIT,
      run_attempt: "1",
      ref,
      workflow_ref:
        repository + "/.github/workflows/android-white-label-build.yml@" + ref,
      run_id: String(run),
    })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuedAt()
      .setExpirationTime("5m")
      .setIssuer("https://token.actions.githubusercontent.com")
      .setAudience("zaysine-build-" + id)
      .sign(privateKey);
    const dir = await mkdtemp(tmp + "/shop-");
    await writeFile(dir + "/jwt", token, { mode: 0o600 });
    const env: NodeJS.ProcessEnv = {
      NODE_ENV: "production",
      GITHUB_SHA: e.BUILD_COMMIT,
      GITHUB_ACTIONS: "true",
      GITHUB_REF: ref,
      RUNNER_TEMP: dir,
      MANIFEST: "private",
      FACTORY_MODE: "unsigned",
      PREVIEW_APP: j.app,
      STUDIO_RUNNER_ORIGIN: e.APP_URL,
      REQUEST_ID: id,
      ACTIONS_ID_TOKEN_REQUEST_URL: "https://issuer.invalid/token",
      ACTIONS_ID_TOKEN_REQUEST_TOKEN: "fixture",
      JWT_FILE: dir + "/jwt",
    };
    for (const k of [
      "PATH",
      "HOME",
      "ANDROID_HOME",
      "ANDROID_USER_HOME",
      "BUNDLETOOL",
      "JAVA_HOME",
      "GRADLE_USER_HOME",
      "LANG",
    ])
      env[k] = e[k];
    await task("transfer-fixture", ["--compile"], env);
    await query(
      "INSERT INTO studio_leases(build,lease,leased_until) VALUES($1,gen_random_uuid(),now()-interval '1 minute')",
      [id],
    );
    await task(
      "transfer-fixture",
      ["--verify", "--once"],
      {
        ...e,
        REQUEST_ID: id,
        FIXTURE_RUN: String(run),
        ...(attempt === 1 ? { BUILD_BUCKET: "missing-intentionally" } : {}),
      },
      attempt === 1 ? 1 : 0,
    );
    if (attempt === 1) {
      await advance();
      assert.equal(
        (await query("select failure from android_builds where id=$1", [id]))[0]
          .failure,
        "UPLOAD",
      );
      assert(
        !(await query("select from android_artifacts where build=$1", [id]))
          .length,
      );
      await control(admin.id, j.id, "retry");
      continue;
    }
    await advance();
    const files = await query(
      "select id,kind,digest,certificate from android_artifacts where build=$1",
      [id],
    );
    assert.equal(files.length, 2);
    for (const file of files) {
      const bytes = (await download(admin.id, file.id)).bytes;
      assert(sha(bytes) === file.digest);
      await writeFile(
        out + "/" + slug + "-" + index + "." + file.kind.toLowerCase(),
        bytes,
      );
      console.log(
        slug,
        index,
        file.kind,
        bytes.length,
        file.digest,
        file.certificate,
        Date.now() - start,
      );
      certs.add(file.certificate);
    }
    assert.equal(certs.size, Math.min(index + 1, 3));
    const { link } = await control(admin.id, j.id, "CUSTOMER");
    assert(link);
    const t = link.split("#")[1];
    assert.equal(
      sha((await redeem(t)).bytes),
      files.find((f) => f.kind === "APK")!.digest,
    );
    if (index === 1) {
      const grant = await control(admin.id, j.id, "MERCHANT");
      const privateToken = grant.link!.split("#")[1];
      await assert.rejects(redeem(privateToken));
      await assert.rejects(redeem(privateToken, admin.id));
      await redeem(privateToken, buyer.id);
      await administer(admin.id, { action: "SUSPENDED", slug });
      await assert.rejects(redeem(t));
      await administer(admin.id, { action: "ACTIVE", slug });
      await assert.rejects(redeem(t));
      const renewed = (await control(admin.id, j.id, "CUSTOMER")).link!.split(
        "#",
      )[1];
      await redeem(renewed);
      await query(
        "UPDATE factory_grants SET expires=now()-interval '1 second' WHERE job=$1",
        [j.id],
      );
      await assert.rejects(redeem(renewed));
      console.log("Membership, suspension, restoration and expiry passed");
    }
    await control(admin.id, j.id, "revoke");
    await assert.rejects(redeem(t));
    if (index === 0) {
      const p = spawn("bash", ["scripts/factory-merchant.sh"], {
        stdio: "inherit",
      });
      assert.equal(await new Promise((resolve) => p.on("exit", resolve)), 0);
      await browser!.finish();
    }
    if (index === 2) {
      await writeFile(tmp + "/other", randomBytes(32), { mode: 0o600 });
      await rotate(tmp + "/other");
      await assert.rejects(checkVault());
      e.FACTORY_KEY_FILE = tmp + "/other";
      assert.equal(await checkVault(), 3);
    }
  }
} finally {
  await browser?.close();
  server.kill();
  await pool.end();
}
