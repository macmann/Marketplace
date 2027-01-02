import { step, gradleFailure, BuildFailure } from "./diagnostics";
import { verifySigner } from "./signing";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { generate, type Manifest } from "./manifest";
export const run = promisify(execFile);
export async function compile(
  m: Manifest,
  asset: Buffer,
  dir: string,
  splash?: Buffer,
) {
  const kind = m.signing?.managed ? undefined : await verifySigner(m);
  const env = { ...process.env, ...(kind ? { BUILD_STORE_TYPE: kind } : {}) };
  const head = await step("SOURCE_MISMATCH", async () => {
    const head = (await run("git", ["rev-parse", "HEAD"])).stdout.trim();
    await run("git", ["diff", "--exit-code", "HEAD", "--", "mobile/android"]);
    if (head !== m.source) throw new BuildFailure("SOURCE_MISMATCH");
    return head;
  });
  await step("RESOURCES_FAILED", () => generate(m, head, asset, dir, splash));
  const tasks = m.outputs.map((o) =>
    o === "APK" ? "assembleCustomDebug" : "bundleCustomDebug",
  );
  await run(
    "./gradlew",
    [
      "-PgeneratedShop=" + dir,
      ...(m.origin ? ["-PcustomerOrigin=" + m.origin] : []),
      ...(m.signing ? ["--no-daemon", "--no-configuration-cache"] : []),
      ...tasks,
    ],
    {
      env,
      cwd: "mobile/android",
      timeout: 1200000,
      maxBuffer: 8000000,
    },
  ).catch((error) => {
    throw gradleFailure(error);
  });
  if (!m.signing?.managed && m.outputs.includes("AAB"))
    await step("AAB_SIGN", () =>
      run("python3", ["scripts/android-sign.py", dir], {
        env,
        timeout: 150000,
      }),
    );
}
