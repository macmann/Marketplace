// Disposable integration harness. Only GitHub's identity issuer and Actions API
// are substituted. The child has no database or provider token.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateKeyPair, SignJWT } from "jose";
import { developmentOnly } from "../lib/commerce/development";
import { exchange } from "../lib/builds/runner";
import { query } from "../lib/db";

const real = global.fetch;
if (process.argv.includes("--runner")) {
  const origin = process.env.TEST_ORIGIN!;
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  global.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "https://exchange.invalid");
    if (url.pathname === "/token") {
      assert.equal(
        url.searchParams.get("audience"),
        "zaysine-build-" + process.env.REQUEST_ID,
      );
      return Response.json({ value: process.env.TEST_JWT });
    }
    assert.equal(url.pathname, "/api/studio/runner");
    return real(origin + url.pathname, init);
  };
  await import("./android-ci");
} else {
  developmentOnly();
  assert.equal(process.env.BUILD_GITHUB_TOKEN, "isolated-test");
  assert.equal(process.env.BUILD_REF, "wl-07.1");
  const jobs = await query(
    "select id,provider,dispatch_mode,manifest from android_builds where status='QUEUED'",
  );
  assert.equal(jobs.length, 1);
  const [job] = jobs;
  assert.equal(job.provider, "github");
  assert.equal(job.dispatch_mode, "private");
  const source = process.env.BUILD_COMMIT!;
  assert.equal(job.manifest.source, source);
  const dir = await mkdtemp(join(tmpdir(), "studio-exchange-"));
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const id = Date.now(),
    path = ".github/workflows/android-white-label-build.yml",
    repository = "macmann/Marketplace",
    ref = "refs/heads/wl-07.1";
  const token = await new SignJWT({
    repository,
    ref,
    sha: source,
    workflow_sha: source,
    event_name: "workflow_dispatch",
    run_attempt: "1",
    run_id: String(id),
    workflow_ref: repository + "/" + path + "@" + ref,
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .setIssuer("https://token.actions.githubusercontent.com")
    .setAudience("zaysine-build-" + job.id)
    .sign(privateKey);
  const run = {
    id,
    path,
    repository: { full_name: repository },
    event: "workflow_dispatch",
    head_sha: source,
    display_title: "android-" + job.id,
    status: "in_progress",
    conclusion: "",
  };
  const received: string[] = [];
  const server = createServer(async (req, res) => {
    try {
      assert.equal(req.url, "/api/studio/runner");
      const chunks: Buffer[] = [];
      for await (const part of req) chunks.push(part);
      const body = req.method === "PUT" ? Buffer.concat(chunks) : undefined;
      const response = await exchange(
        new Request("http://127.0.0.1" + req.url, {
          headers: req.headers as Record<string, string>,
          method: req.method,
          body: body ? new Uint8Array(body) : undefined,
        }),
        async () => publicKey,
      );
      if (response.ok) received.push(req.method!);
      console.log("Exchange", req.method, response.status);
      res.writeHead(response.status);
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      res.writeHead(403);
      res.end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const origin = "http://127.0.0.1:" + address.port;
  const headers = { authorization: "Bearer " + token, "x-build": job.id };
  assert.equal(
    (await real(origin + "/api/studio/runner", { headers })).status,
    409,
  );
  assert.equal(
    (
      await real(origin + "/api/studio/runner", {
        headers: { ...headers, "x-build": crypto.randomUUID() },
      })
    ).status,
    403,
  );
  let launched = false;
  global.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "https://api.github.com");
    if (url.pathname.endsWith("/commits/wl-07.1"))
      return Response.json({ sha: source });
    if (url.pathname.endsWith("/dispatches")) {
      assert.deepEqual(JSON.parse(String(init?.body)), {
        ref: "wl-07.1",
        inputs: { request: job.id, manifest: "private" },
      });
      assert(!launched);
      launched = true;
      const env: NodeJS.ProcessEnv = {
        NODE_ENV: "test",
        TEST_JWT: token,
        TEST_ORIGIN: origin,
        GITHUB_SHA: source,
        MANIFEST: "private",
        REQUEST_ID: job.id,
        RUNNER_TEMP: dir,
        STUDIO_RUNNER_ORIGIN: "https://exchange.invalid",
        ACTIONS_ID_TOKEN_REQUEST_URL: "https://exchange.invalid/token",
        ACTIONS_ID_TOKEN_REQUEST_TOKEN: "test",
      };
      for (const key of [
        "PATH",
        "HOME",
        "TMPDIR",
        "JAVA_HOME",
        "JAVA_TOOL_OPTIONS",
        "GRADLE_USER_HOME",
        "ANDROID_HOME",
        "ANDROID_USER_HOME",
        "BUILD_SIGNING_PROFILE",
        "BUILD_KEYSTORE",
        "BUILD_PASSWORD_FILE",
        "BUILD_KEY_ALIAS",
        "BUILD_CERTIFICATE",
        "BUNDLETOOL",
      ])
        env[key] = process.env[key];
      const child = spawn(
        process.execPath,
        ["--import", "tsx", "scripts/studio-exchange-check.ts", "--runner"],
        { env, stdio: "inherit" },
      );
      child.on("exit", (code) => {
        run.status = "completed";
        run.conclusion = code === 0 ? "success" : "failure";
      });
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith("/runs"))
      return Response.json({ workflow_runs: launched ? [run] : [] });
    assert(url.pathname.endsWith("/runs/" + id));
    return Response.json(run);
  };
  try {
    process.argv.push("--once");
    await import("./android-worker");
    assert.deepEqual(received, ["GET", "PUT"]);
    assert.equal(run.conclusion, "success");
  } finally {
    server.close();
    await rm(dir, { recursive: true, force: true });
  }
}
