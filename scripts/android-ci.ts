import { readFile, mkdir, copyFile, writeFile } from "node:fs/promises";
import { compile, run } from "../lib/builds/compiler";
import { validate } from "../lib/builds/manifest";
import fixture from "../tests/fixtures/android/example.json";
const source = process.env.GITHUB_SHA!;
const m = validate(
  process.env.MANIFEST
    ? JSON.parse(process.env.MANIFEST)
    : { ...fixture, source },
  source,
);
if (process.env.REQUEST_ID !== m.buildId) throw Error("Incorrect request");
const dir = process.env.RUNNER_TEMP + "/merchant";
await compile(
  m,
  await readFile("tests/fixtures/android/" + m.icon + ".webp"),
  dir,
);
const certificate = (
  await run("python3", ["scripts/android-verify.py", dir])
).stdout.trim();
await mkdir(dir + "/result");
await writeFile(dir + "/result/certificate.txt", certificate);
for (const kind of m.outputs) {
  const path =
    kind === "APK"
      ? "apk/custom/debug/app-custom-debug.apk"
      : "bundle/customDebug/app-custom-debug.aab";
  await copyFile(dir + "/build/outputs/" + path, dir + "/result/" + kind);
}
