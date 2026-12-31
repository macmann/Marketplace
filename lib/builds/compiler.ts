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
  await verifySigner(m);
  const head = (await run("git", ["rev-parse", "HEAD"])).stdout.trim();
  await run("git", ["diff", "--exit-code", "HEAD", "--", "mobile/android"]);
  await generate(m, head, asset, dir, splash);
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
      cwd: "mobile/android",
      timeout: 1200000,
      maxBuffer: 8000000,
    },
  );
  if (m.outputs.includes("AAB"))
    await run("python3", ["scripts/android-sign.py", dir], { timeout: 150000 });
}
