import { mkdir, mkdtemp, copyFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { writeFile } from "node:fs/promises";
import { developmentOnly } from "../lib/commerce/development";
import { query, pool } from "../lib/db";
import { configuration } from "../lib/mobile/configuration";
import { generate, validate } from "../lib/builds/manifest";
import { run } from "../lib/builds/compiler";
developmentOnly();
const studio = process.argv.includes("--studio");
try {
  const builds = await query(
    studio
      ? "SELECT DISTINCT ON (app) manifest,asset,splash FROM android_builds WHERE status='SUCCEEDED' AND manifest->>'slug'='shwethazin' ORDER BY app,version DESC"
      : "SELECT DISTINCT ON (app) manifest,asset FROM android_builds WHERE status='SUCCEEDED' AND manifest->>'slug' IN ('goldenrose','novatech') ORDER BY app,version",
  );
  if (studio && !builds.length) throw Error("Missing studio build");
  for (const b of builds) {
    const m = validate(b.manifest, process.env.BUILD_COMMIT!);
    const dir = await mkdtemp(join(tmpdir(), "screens-"));
    try {
      await generate(m, m.source, b.asset, dir, b.splash);
      const data = await configuration(m.appId, {
        build: m.versionCode,
        ...(studio
          ? {
              engine: "2.0.0",
              schemas: "1,2",
              templates: "boutique.v1,catalog.v1,luxe.v1,market.v1",
            }
          : {}),
      });
      if (data.store?.id !== m.storeId) throw Error("Incorrect store");
      await mkdir(dir + "/test");
      await writeFile(
        dir + "/test/custom-bootstrap.json",
        JSON.stringify({
          data,
          meta: { requestId: m.buildId, apiVersion: "v1" },
        }),
      );
      await run(
        "./gradlew",
        [
          "-I",
          resolve("scripts/android-screens.gradle"),
          "-PgeneratedShop=" + dir,
          "testCustomDebugUnitTest",
          "--tests",
          "*.ScreenTest.guestAndLogin",
          "--tests",
          "*.ScreenTest.launcherArtwork",
          "--tests",
          "*.ScreenTest.smallBurmese",
        ],
        { cwd: "mobile/android", timeout: 600000 },
      );
      const out =
        (studio
          ? "docs/white-label/wl-07.1/screens/"
          : "docs/white-label/wl-06/screens/") + m.slug;
      await mkdir(out, { recursive: true });
      for (const name of ["home", "small-my", "launcher"])
        await copyFile(
          "mobile/android/app/build/screens/custom/" + name + ".png",
          out + "/" + name + ".png",
        );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
} finally {
  await pool.end();
}
