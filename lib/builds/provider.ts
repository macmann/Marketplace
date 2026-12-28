import { setTimeout as delay } from "node:timers/promises";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { query } from "../db";
import { compile, run } from "./compiler";
import { sha, type Manifest } from "./manifest";

const repo = "macmann/Marketplace";
const workflow = "android-white-label-build.yml";
type ActionsRun = {
  id: number;
  head_sha: string;
  display_title: string;
  repository: { full_name: string };
  path: string;
  event: string;
  status: string;
  conclusion: string;
};
export function matches(r: ActionsRun, m: Manifest) {
  return (
    r.repository.full_name === repo &&
    r.path === ".github/workflows/" + workflow &&
    r.event === "workflow_dispatch" &&
    r.head_sha === m.source &&
    r.display_title === "android-" + m.buildId &&
    Number.isSafeInteger(r.id)
  );
}
interface BuildProvider {
  build(m: Manifest, asset: Buffer, dir: string): Promise<string | undefined>;
}
class LocalDevelopment implements BuildProvider {
  async build(m: Manifest, asset: Buffer, dir: string) {
    await compile(m, asset, dir);
    return process.env.BUILD_CERTIFICATE;
  }
}
class GitHubActions implements BuildProvider {
  constructor(private token: string) {}
  async api(path: string, body?: object) {
    const response = await fetch(
      "https://api.github.com/repos/" + repo + "/" + path,
      {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + this.token,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(30000),
      },
    );
    if (!response.ok) throw Error("GitHub API failure");
    return response;
  }
  async find(m: Manifest) {
    const runs: ActionsRun[] = (
      await (
        await this.api(
          "actions/workflows/" +
            workflow +
            "/runs?event=workflow_dispatch&head_sha=" +
            m.source,
        )
      ).json()
    ).workflow_runs;
    const found = runs.filter((r) => matches(r, m));
    if (found.length > 1) throw Error("Ambiguous run");
    return found[0];
  }
  async build(m: Manifest, asset: Buffer, dir: string) {
    if (
      sha(asset) !== m.icon ||
      sha(await readFile("tests/fixtures/android/" + m.icon + ".webp")) !==
        m.icon
    )
      throw Error("Only development fixtures supported");
    const ref = process.env.BUILD_REF;
    if (
      !ref ||
      !["wl-06", "main"].includes(ref) ||
      (await (await this.api("commits/" + ref)).json()).sha !== m.source
    )
      throw Error("Unapproved engine");
    let job = await this.find(m);
    if (!job)
      await this.api("actions/workflows/" + workflow + "/dispatches", {
        ref,
        inputs: { request: m.buildId, manifest: JSON.stringify(m) },
      }).catch(() => undefined);
    for (let i = 0; i < 150; i++) {
      await delay(10000);
      job = job
        ? await (await this.api("actions/runs/" + job.id)).json()
        : await this.find(m);
      if (!job) continue;
      if (!matches(job, m)) throw Error("Unexpected run");
      const [link] = await query(
        "INSERT INTO android_runs(build,run_id) VALUES($1,$2) ON CONFLICT(build) DO UPDATE SET build=excluded.build RETURNING run_id",
        [m.buildId, job.id],
      );
      if (String(job.id) !== link.run_id) throw Error("Run changed");
      const [b] = await query("SELECT status FROM android_builds WHERE id=$1", [
        m.buildId,
      ]);
      if (b.status !== "RUNNING") {
        if (job.status !== "completed")
          await this.api("actions/runs/" + job.id + "/cancel", {});
        throw Error("Cancelled");
      }
      if (job.status !== "completed") continue;
      if (job.conclusion !== "success") throw Error("External failure");
      const artifacts = (
        await (await this.api("actions/runs/" + job.id + "/artifacts")).json()
      ).artifacts;
      if (
        artifacts.length !== 1 ||
        artifacts[0].name !== job.display_title ||
        artifacts[0].expired ||
        artifacts[0].size_in_bytes > 120000000
      )
        throw Error("Invalid artifact");
      const zip = Buffer.from(
        await (
          await this.api("actions/artifacts/" + artifacts[0].id + "/zip")
        ).arrayBuffer(),
      );
      if ("sha256:" + sha(zip) !== artifacts[0].digest)
        throw Error("Corrupt transfer");
      await writeFile(dir + "/result.zip", zip);
      await writeFile(dir + "/manifest.json", JSON.stringify(m));
      for (const kind of m.outputs) {
        const sub = kind === "APK" ? "apk/custom/debug" : "bundle/customDebug";
        const out = dir + "/build/outputs/" + sub;
        await mkdir(out, { recursive: true });
        const file = await run("unzip", ["-p", dir + "/result.zip", kind], {
          encoding: "buffer",
          maxBuffer: 100000000,
        });
        await writeFile(
          out + "/app-custom-debug." + kind.toLowerCase(),
          file.stdout,
        );
      }
      const cert = (
        await run("unzip", ["-p", dir + "/result.zip", "certificate.txt"])
      ).stdout.trim();
      if (
        !/^[a-f0-9]{64}$/.test(cert) ||
        (process.env.BUILD_CERTIFICATE &&
          cert !== process.env.BUILD_CERTIFICATE)
      )
        throw Error("Invalid certificate");
      return cert;
    }
    throw Error("External timeout");
  }
}
export function provider(): BuildProvider {
  switch (process.env.BUILD_PROVIDER ?? "local") {
    case "local":
      return new LocalDevelopment();
    case "github":
      if (process.env.BUILD_GITHUB_TOKEN)
        return new GitHubActions(process.env.BUILD_GITHUB_TOKEN);
  }
  throw Error("Unsupported or unconfigured build provider");
}
