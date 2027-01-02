// Disposable CI. Real standalone HTTP, PostgreSQL, signing, verifier and S3.
// Substitute only external GitHub issuance, key discovery and completed-run lookup.
import assert from "node:assert/strict";
import { request } from "node:http";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { randomUUID, randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { CreateBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { query, pool } from "../lib/db";
import { operateBuild } from "../lib/builds/service";
import { download } from "../lib/builds/storage";
import { sha } from "../lib/builds/manifest";
const e = process.env,
  exec = promisify(execFile),
  host = "staging.zaysine.online",
  path = "/api/studio/runner",
  repository = "macmann/Marketplace",
  run = Number(e.FIXTURE_RUN || 1234567);
function http(
  port: number,
  headers: Record<string, string>,
  body?: Uint8Array,
  interrupt = false,
) {
  return new Promise<Response>((resolve, reject) => {
    const req = request(
      {
        hostname: "127.0.0.1",
        port,
        path,
        method: body ? "PUT" : "GET",
        headers: { host, ...headers },
        agent: false,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () =>
          resolve(
            new Response(chunks.length ? Buffer.concat(chunks) : null, {
              status: res.statusCode,
            }),
          ),
        );
      },
    );
    req.on("error", reject);
    req.setTimeout(90000, () => req.destroy());
    if (interrupt) {
      req.write(body);
      setTimeout(() => req.destroy(), 500);
    } else req.end(body);
  });
}
if (!process.argv.includes("--compile")) {
  assert(
    e.DATABASE_URL === "postgres://postgres@127.0.0.1:5494/zaysine_staging" &&
      e.BUILD_ENDPOINT === "https://127.0.0.1:9000" &&
      e.BUILD_GITHUB_TOKEN === "fixture" &&
      e.GITHUB_ACTIONS === "true",
  );
}
if (process.argv.includes("--compile")) {
  global.fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.origin === "https://issuer.invalid") {
      assert(
        url.searchParams.get("audience") === "zaysine-build-" + e.REQUEST_ID,
      );
      return Response.json({ value: await readFile(e.JWT_FILE!, "utf8") });
    }
    assert(url.origin === "https://" + host && url.pathname === path);
    const headers = Object.fromEntries(new Headers(init?.headers));

    const bytes = init?.body as Uint8Array | undefined;
    if (bytes) headers["content-length"] = String(bytes.length);
    if (bytes && !e.FACTORY_MODE) {
      const start = Date.now();
      assert.equal((await http(3213, headers, bytes)).status, 403);
      console.log("baseline signed PUT 403 ms", Date.now() - start);
    }
    const start = Date.now();
    const res = await http(3215, headers, bytes);
    if (bytes)
      console.log("fixed signed PUT", res.status, "ms", Date.now() - start);
    return res;
  };
  await import("./android-ci");
} else if (process.argv.includes("--verify")) {
  let first = true;
  global.fetch = async (input) => {
    assert(
      String(input) ===
        "https://api.github.com/repos/" + repository + "/actions/runs/" + run,
    );
    if (first && e.FIXTURE_RUN) {
      first = false;
      console.log("Simulating transient provider outage");
      return new Response(null, {
        status: 503,
        headers: { "retry-after": "0" },
      });
    }
    return Response.json({
      id: run,
      path: ".github/workflows/android-white-label-build.yml",
      repository: { full_name: repository },
      event: "workflow_dispatch",
      head_sha: e.BUILD_COMMIT,
      display_title: "android-" + e.REQUEST_ID,
      status: "completed",
      conclusion: "success",
    });
  };
  await import("./android-worker");
} else {
  const temp = await mkdtemp(e.RUNNER_TEMP + "/transfer-");
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const servers: ReturnType<typeof spawn>[] = [];
  const logs: string[] = [];
  async function server(dir: string, port: number) {
    const child = spawn(
      process.execPath,
      [
        "--require",
        process.cwd() + "/tests/runner-jwks.cjs",
        dir + "/.next/standalone/server.js",
      ],
      {
        env: {
          ...e,
          HOSTNAME: "127.0.0.1",
          PORT: String(port),
          FIXTURE_JWK: JSON.stringify(await exportJWK(publicKey)),
        },
      },
    );
    servers.push(child);
    let ready = false;
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (chunk) => {
        const line = String(chunk);
        logs.push(line);
        if (line.includes("Ready in")) ready = true;
        if (line.includes("Request body exceeded"))
          console.log("proxy threshold warning", port);
        for (const l of line.split("\n"))
          if (l.startsWith('{"event":"studio.exchange"')) console.log(port, l);
      });
    for (let i = 0; i < 100 && !ready; i++) await delay(100);
    assert(ready, "standalone startup");
    return async () =>
      Number(
        (await readFile("/proc/" + child.pid + "/status", "utf8")).match(
          /VmHWM:\s+(\d+)/,
        )![1],
      );
  }
  try {
    const [app] = await query(
      "select id,identifier from mobile_applications where identifier='online.zaysine.shops.goldenrose'",
    );
    const [admin] = await query(
      "select id from users where email='operator@staging.invalid'",
    );
    const [buyer] = await query(
      "select id from users where email='buyer@staging.invalid'",
    );
    assert(!(await query("select 1 from android_builds")).length);
    const pass = randomBytes(24).toString("hex"),
      alias = "goldenrose-preview",
      store = temp + "/key.p12";
    await writeFile(temp + "/pass", pass, { mode: 0o600 });
    const args = [
      "-storetype",
      "PKCS12",
      "-alias",
      alias,
      "-keystore",
      store,
      "-storepass:file",
      temp + "/pass",
    ];
    await exec("keytool", [
      "-genkeypair",
      ...args,
      "-keyalg",
      "RSA",
      "-keysize",
      "3072",
      "-validity",
      "7",
      "-dname",
      "CN=Disposable Fixture",
    ]);
    const certificate = sha(
      (await exec("keytool", ["-exportcert", ...args], { encoding: "buffer" }))
        .stdout,
    );
    e.ANDROID_SIGNERS = JSON.stringify([
      {
        app: app.id,
        package: app.identifier,
        profile: "MERCHANT_PREVIEW",
        state: "ACTIVE",
        expires: "2099-01-01T00:00:00Z",
        certificate,
      },
    ]);
    const build = await operateBuild(admin.id, {
      action: "request",
      app: app.id,
      versionName: "1.0.0",
      secondary: "#fff5f5",
      outputs: ["APK", "AAB"],
      key: randomUUID(),
    });
    assert("id" in build);
    const id = String(build.id);
    await query("UPDATE android_builds SET status='RUNNING' WHERE id=$1", [id]);
    await query("INSERT INTO android_runs(build,run_id) VALUES($1,$2)", [
      id,
      run,
    ]);
    const ref = "refs/heads/main";
    function token(extra: Record<string, string> = {}) {
      return new SignJWT({
        environment: "preview-" + app.id,
        repository,
        event_name: "workflow_dispatch",
        sha: e.BUILD_COMMIT,
        workflow_sha: e.BUILD_COMMIT,
        run_attempt: "1",
        ref,
        workflow_ref:
          repository +
          "/.github/workflows/android-white-label-build.yml@" +
          ref,
        run_id: String(run),
        ...extra,
      })
        .setProtectedHeader({ alg: "RS256" })
        .setIssuedAt()
        .setExpirationTime("4m")
        .setIssuer("https://token.actions.githubusercontent.com")
        .setAudience("zaysine-build-" + id)
        .sign(privateKey);
    }
    const auth = async (extra = {}) => ({
      "x-build": id,
      authorization: "Bearer " + (await token(extra)),
    });
    const results = () =>
      query(
        "SELECT octet_length(archive) bytes,encode(sha256(archive),'hex') digest FROM studio_runner_results WHERE build=$1",
        [id],
      );
    const peak = await server(".", 3214);
    const get = async (headers: Record<string, string>, status: number) =>
      assert.equal((await http(3214, headers)).status, status);
    await get({}, 401);
    for (const other of ["goldenrose." + host, "unknown.invalid", "localhost"])
      await get(
        { ...(await auth()), host: other, "x-forwarded-host": host },
        404,
      );
    await get(await auth({ environment: "factory-preview" }), 403);
    await get(await auth({ repository: "wrong/repo" }), 403);
    await get(await auth({ sha: "0".repeat(40) }), 403);
    await get(await auth({ run_id: "123" }), 409);
    await get(await auth(), 200);
    const small = Buffer.alloc(1024);
    async function send(
      bytes: Buffer,
      status: number,
      extra = {},
      port = 3214,
    ) {
      const headers = {
        ...(await auth()),
        "x-checksum": sha(bytes),
        "content-length": String(bytes.length),
        ...extra,
      };
      const start = Date.now();
      const response = await http(port, headers, bytes);
      console.log({
        port,
        size: bytes.length,
        status: response.status,
        ms: Date.now() - start,
        peakKiB: await peak(),
      });
      assert.equal(response.status, status);
    }
    await send(small, 422, { "x-checksum": "0".repeat(64) });
    await send(Buffer.alloc(0), 400);
    assert.equal(
      (
        await http(
          3214,
          { ...(await auth()), "transfer-encoding": "chunked" },
          small,
        )
      ).status,
      411,
    );
    for (const n of [1025, 10000000])
      await assert.rejects(
        http(
          3214,
          { ...(await auth()), "content-length": String(n) },
          small,
          true,
        ),
      );
    await delay(500);
    assert(logs.some((l) => l.includes("BODY_TRUNCATED")));
    await query(
      "ALTER TABLE studio_runner_results ADD CONSTRAINT fixture_failure CHECK(false)",
    );
    await send(small, 503);
    await query(
      "ALTER TABLE studio_runner_results DROP CONSTRAINT fixture_failure",
    );
    // Simulate states on this newly created fixture only, including a stale timestamp.
    async function state(
      status: string,
      minutes: number,
      application = app.id,
    ) {
      const db = await pool.connect();
      try {
        await db.query("BEGIN");
        await db.query("SET LOCAL session_replication_role=replica");
        await db.query(
          "UPDATE android_builds SET status=$2,app=$4,updated=now()-$3::int*interval '1 minute' WHERE id=$1",
          [id, status, minutes, application],
        );
        await db.query("COMMIT");
      } finally {
        db.release(true);
      }
    }
    const [other] = await query(
      "select id from mobile_applications where identifier='online.zaysine.shops.novatech'",
    );
    await state("RUNNING", 0, other.id);
    await send(small, 409);
    await state("CANCELLED", 0);
    await send(small, 409);
    await state("RUNNING", 31);
    await send(small, 409);
    await state("RUNNING", 0);
    await query("UPDATE mobile_applications SET maintenance=true WHERE id=$1", [
      app.id,
    ]);
    await send(small, 409);
    await query(
      "UPDATE mobile_applications SET maintenance=false WHERE id=$1",
      [app.id],
    );
    assert.deepEqual(await results(), []);
    for (const size of [1, 9, 10, 11, 25, 50, 100]
      .map((n) => n * 1024 * 1024)
      .concat(120000000)) {
      const bytes = randomBytes(size);
      await send(bytes, 204);
      if (size === 1048576) await send(bytes, 409);
      assert.deepEqual(await results(), [{ bytes: size, digest: sha(bytes) }]);
      await query("DELETE FROM studio_runner_results WHERE build=$1", [id]);
    }
    await send(Buffer.alloc(120000001), 413);
    assert.deepEqual(await results(), []);
    assert(!logs.some((l) => l.includes("Request body exceeded")));
    for (const code of [
      "BUILD_CANCELLED",
      "BUILD_EXPIRED",
      "ARCHIVE_DUPLICATE",
      "PERSISTENCE_FAILURE",
      "CHECKSUM_MISMATCH",
    ])
      assert(
        logs.some((l) => l.includes(code)),
        code,
      );
    const signedPeak = await server(".", 3215);
    const oldPeak = await server("/tmp/prior14", 3213);
    const jwt = temp + "/jwt";
    const refresh = async () => writeFile(jwt, await token(), { mode: 0o600 });
    await refresh();
    const timer = setInterval(refresh, 60000);
    const child = async (mode: string, env: NodeJS.ProcessEnv) => {
      const p = spawn(
        process.execPath,
        ["--import", "tsx", "scripts/transfer-fixture.ts", mode, "--once"],
        { env, stdio: "inherit" },
      );
      assert.equal(await new Promise((resolve) => p.on("exit", resolve)), 0);
    };
    try {
      const env: NodeJS.ProcessEnv = {
        NODE_ENV: "production",
        GITHUB_SHA: e.BUILD_COMMIT,
        GITHUB_ACTIONS: "true",
        GITHUB_REF: "refs/heads/main",
        RUNNER_TEMP: temp,
        MANIFEST: "private",
        PREVIEW_STORE: (await readFile(store)).toString("base64"),
        PREVIEW_PASSWORD: pass,
        PREVIEW_APP: app.id,
        PREVIEW_ALIAS: alias,
        STUDIO_RUNNER_ORIGIN: "https://" + host,
        REQUEST_ID: id,
        ACTIONS_ID_TOKEN_REQUEST_URL: "https://issuer.invalid/token",
        ACTIONS_ID_TOKEN_REQUEST_TOKEN: "fixture",
        JWT_FILE: jwt,
      };
      for (const key of [
        "PATH",
        "HOME",
        "ANDROID_HOME",
        "ANDROID_USER_HOME",
        "BUNDLETOOL",
        "JAVA_HOME",
        "GRADLE_USER_HOME",
        "LANG",
      ])
        env[key] = e[key];
      await child("--compile", env);
    } finally {
      clearInterval(timer);
    }
    const dir = temp + "/merchant",
      zip = await readFile(dir + "/result.zip");
    assert(logs.some((l) => l.includes("Request body exceeded")));
    assert.deepEqual(await results(), [
      { bytes: zip.length, digest: sha(zip) },
    ]);
    console.log({
      archiveBytes: zip.length,
      digest: sha(zip),
      oldPeakKiB: await oldPeak(),
      fixedPeakKiB: await signedPeak(),
      matrixPeakKiB: await peak(),
    });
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
    await query(
      "INSERT INTO studio_leases(build,lease,leased_until) VALUES($1,gen_random_uuid(),now()-interval '1 minute')",
      [id],
    );
    await child("--verify", { ...e, REQUEST_ID: id });
    const rows = await query(
      "select id,kind,backend,digest,bytes,certificate from android_artifacts where build=$1 order by kind",
      [id],
    );
    assert.deepEqual(
      rows.map((r) => r.kind),
      ["AAB", "APK"],
    );
    for (const row of rows) {
      assert.equal(row.backend, "s3");
      assert.equal(row.certificate, certificate);
      await assert.rejects(download(buyer.id, row.id));
      const { bytes } = await download(admin.id, row.id);
      assert.equal(
        sha(bytes),
        sha(await readFile(dir + "/result/" + row.kind)),
      );
      assert.equal(sha(bytes), row.digest);
      console.log({
        kind: row.kind,
        bytes: bytes.length,
        backend: row.backend,
      });
      await writeFile(
        dir +
          "/build/outputs/" +
          (row.kind === "APK"
            ? "apk/custom/debug/app-custom-debug.apk"
            : "bundle/customDebug/app-custom-debug.aab"),
        bytes,
      );
    }
    assert(
      (
        await exec("python3", ["scripts/android-verify.py", dir])
      ).stdout.trim() === certificate,
    );
    assert.deepEqual(await results(), []);
    assert.deepEqual(
      await query("select status from android_builds where id=$1", [id]),
      [{ status: "SUCCEEDED" }],
    );
    console.log(
      "SUCCEEDED, 0 transient rows, 2 private downloads reverified, buyer denied",
    );
  } finally {
    for (const server of servers) server.kill();
    await pool.end();
    await rm(temp, { recursive: true, force: true });
  }
}
