import { stagingOnly } from "../lib/staging";
import { pool, query } from "../lib/db";
import { bot } from "../lib/imports/telegram";
import { config } from "../lib/imports/schema";
import { openai, client } from "../lib/imports/provider";
import { operateBuild } from "../lib/builds/service";
import { studioEnvironment } from "../lib/builds/environment";
import { download } from "../lib/builds/storage";
import { passwordUser } from "../lib/auth";
import { readFile, lstat } from "node:fs/promises";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
const e = process.env;
try {
  stagingOnly();
  const mode = process.argv[2];
  assert(process.argv.length === 3);
  const file = e.STAGING_ACCOUNTS!;
  const info = await lstat(file);
  assert(info.isFile() && !(info.mode & 0o077));
  const { operator } = JSON.parse(await readFile(file, "utf8"));
  const actor = await passwordUser("operator@staging.invalid", operator);
  assert(actor);
  assert(
    (
      await query(
        "select 1 from users where id=$1 and role='ADMIN' and current_database()='zaysine_staging'",
        [actor.id],
      )
    ).length,
  );
  if (mode === "--send-test-telegram") {
    const chat = e.STAGING_TEST_CHAT!;
    assert(
      /^[1-9]\d+$/.test(chat) && e.STAGING_BOT_TOKEN && e.STAGING_TEST_USERNAME,
    );
    const api = bot(e.STAGING_BOT_TOKEN);
    const target = await api.call("getChat", { chat_id: chat });
    assert(
      target.type === "private" &&
        String(target.id) === chat &&
        target.username === e.STAGING_TEST_USERNAME,
    );
    assert(
      await api.send(chat, "ZaySine staging test only. No order or payment."),
    );
  } else if (mode === "--authorize-one-test-extraction") {
    assert(e.STAGING_OPENAI_KEY);
    const c = config.parse({ enabled: true, provider: "openai" });
    const response = await openai(client(c, e.STAGING_OPENAI_KEY)).extract(
      c,
      "Fictional test bag 30000 MMK",
      { images: [], frames: 0, seconds: 0, partial: false },
    );
    assert(response.result.items.length);
  } else if (mode === "--dispatch-private-preview") {
    assert(studioEnvironment() === "staging.zaysine.online");
    const key = z.uuid().parse(e.STAGING_REQUEST_ID);
    const slug = z.enum(["goldenrose", "novatech"]).parse(e.STAGING_SHOP);
    const [app] = await query(
      "select a.id from mobile_applications a join stores s on s.id=a.store_id where s.slug=$1 and a.platform='ANDROID' and a.identifier='online.zaysine.shops.'||s.slug and a.status='ACTIVE'",
      [slug],
    );
    const b = await operateBuild(actor.id, {
      action: "request",
      app: app.id,
      versionName: "1.0.0",
      secondary: slug === "goldenrose" ? "#fff5f5" : "#e3f2ff",
      outputs: ["APK", "AAB"],
      key,
    });
    assert("id" in b);
    console.log("Tracking private request", b.id);
    let complete = false;
    for (let i = 0; i < 180; i++) {
      const [job] = await query(
        "select status,provider,dispatch_mode,manifest->>'origin' origin from android_builds where id=$1 and actor=$2 and app=$3",
        [b.id, actor.id, app.id],
      );
      assert(
        job.provider === "github" &&
          job.dispatch_mode === "private" &&
          job.origin === e.APP_URL,
      );
      if (job.status === "SUCCEEDED") {
        const files = await query(
          "select id,kind from android_artifacts where build=$1 and deleted is null",
          [b.id],
        );
        assert.deepEqual(files.map((f) => f.kind).sort(), ["AAB", "APK"]);
        for (const file of files) await download(actor.id, file.id);
        complete = true;
        break;
      }
      assert(!["FAILED", "CANCELLED"].includes(job.status));
      await delay(10000);
    }
    assert(complete, "Inspect existing build before retry");
  } else throw Error("Choose exactly one approved provider test");
  console.log("PASS", mode);
} catch {
  console.error(
    "Provider check failed. Verify explicit approval, protected inputs and staging logs. Resume build polling with the same request UUID.",
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
