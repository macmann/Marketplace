import assert from "node:assert/strict";
import sharp from "sharp";
import { randomUUID, randomInt, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { query, pool } from "../lib/db";
import { developmentOnly } from "../lib/commerce/development";
import { resolve } from "../lib/commerce/stores";
import { command, asset, history } from "../lib/imports/jobs";
import { configure, settings } from "../lib/imports/settings";
import { receive, deliver, type Transport } from "../lib/imports/telegram";
import { processOne, maintain } from "../lib/imports/worker";
import { mock } from "../lib/imports/provider";
import { list } from "../lib/catalogue/read";
import { simulation } from "../lib/imports/schema";
import { performance } from "node:perf_hooks";
developmentOnly();
assert(simulation());
const [{ id: actor }] = await query(
  "select id from users where email='operator@wl.invalid'",
);
const store = (await resolve("goldenrose.localhost"))!,
  other = (await resolve("novatech.localhost"))!;
const hook = randomUUID(),
  nonce = randomUUID().slice(0, 7);
const local = {
  enabled: true,
  telegram: true,
  audio: true,
  quota: 10000,
  daily: 1e8,
  monthly: 1e9,
  backlog: 200,
};
const send = (input: unknown) => command(store, actor, input);
const submit = (caption: string, media: string[] = [], reference = "") =>
  send({ action: "submit", caption, media, reference, consent: true });
const get = async (id: string) => (await history(store, actor, id)).job;
const temp = await mkdtemp(join(tmpdir(), "imports-test-"));
async function run() {
  await configure(actor, local, { hook });
  assert.equal((await settings()).secret("hook"), hook);
  assert.equal(
    (
      await query("SELECT secrets->>'hook' AS value FROM import_config")
    )[0].value.includes(hook),
    false,
  );
  while (await processOne()) {}
  const bytes = async (n: number) =>
    new Uint8Array(await readFile("public/studio/shop" + n + ".webp"));
  const image = async (n: number) =>
    asset(
      store,
      actor,
      new File([await bytes(n)], "img.webp", { type: "image/webp" }),
    );
  const img = await image(3);
  const bytesLarge = await sharp(randomBytes(2200 * 2200 * 3), {
    raw: { width: 2200, height: 2200, channels: 3 },
  })
    .png()
    .toBuffer();
  const large = await asset(
    store,
    actor,
    new File([new Uint8Array(bytesLarge)], "large.png", { type: "image/png" }),
  );
  assert(large.id);
  console.log("Accepted large PNG bytes", bytesLarge.length);
  await assert.rejects(
    asset(
      store,
      actor,
      new File([new Uint8Array(16 * 1048576 + 1)], "oversize.png", {
        type: "image/png",
      }),
    ),
  );
  await query(
    "UPDATE shop_media SET created=now()-interval '31 days' WHERE id=$1",
    [large.id],
  );

  assert.equal(img.id, (await image(3)).id);
  await assert.rejects(
    asset(store, actor, new File(["bad"], "x.jpg", { type: "image/jpeg" })),
  );
  await assert.rejects(
    command(other, actor, {
      action: "submit",
      media: [img.id],
      caption: "",
      reference: "",
      consent: true,
    }),
  );
  const caption = "Blue dress " + nonce + "\n၃၅၀၀၀ ကျပ်";
  const repeated = await Promise.all(
    Array.from({ length: 12 }, () => submit(caption, [img.id])),
  );
  assert.equal(new Set(repeated.map((j) => j.id)).size, 1);
  const id = repeated[0].id;
  await assert.rejects(history(other, actor, id));
  await query(
    "UPDATE product_imports SET state='processing',due=now()-interval '1 minute' WHERE id=$1",
    [id],
  );
  assert(await processOne());
  assert.equal((await get(id)).suggestions.items[0].price, 35000);
  const draft = { action: "draft", slot: 0, id, media: [img.id] };
  const drafts = await Promise.all(
    Array.from({ length: 4 }, () => send(draft)),
  );
  assert.equal(new Set(drafts.map((v) => v.product)).size, 1);
  await assert.rejects(list(store.id, "web", { id: drafts[0].product }));
  assert.equal(
    (await list(store.id, "manage", { id: drafts[0].product })).products[0]
      .available,
    false,
  );
  const follow = await submit(caption + "\n#new", [img.id]);
  await processOne();
  assert.equal((await get(follow.id)).match.id, drafts[0].product);
  const link = await submit("", [], "https://www.facebook.com/posts/" + nonce);
  assert.equal(link.state, "clarify");
  await assert.rejects(submit("", [], "https://127.0.0.1/"));
  await send({ action: "cancel", id: link.id });
  await assert.rejects(send({ ...draft, id: link.id }));
  console.log(
    "Passed cross-store isolation, 12 submissions, 4 drafts, lease recovery, matching, links and cancellation",
  );
  const multiple = await submit(
    "Silk " + nonce + " 45k\nBlue wrap 35k\nPink summer 28k",
    [img.id],
  );
  await processOne();
  assert.equal((await get(multiple.id)).suggestions.items.length, 3);
  for (let slot = 0; slot < 3; slot++)
    await send({
      ...draft,
      slot,
      id: multiple.id,
      media: slot === 0 ? [img.id] : [],
    });
  assert.equal((await get(multiple.id)).drafts.length, 3);
  const only = await submit("", [(await image(38)).id]);
  await processOne();
  assert.equal((await get(only.id)).suggestions.items[0].price, null);
  for (const sound of [false, true]) {
    const path = join(temp, "item.mp4");
    execFileSync("ffmpeg", [
      "-loglevel",
      "error",
      "-y",
      "-i",
      "public/studio/shop4.webp",
      ...(sound
        ? process.env.IMPORT_SPEECH_FILE
          ? ["-i", process.env.IMPORT_SPEECH_FILE]
          : ["-f", "lavfi", "-i", "sine=frequency=440"]
        : []),
      "-t",
      "3",
      "-vf",
      "scale=900:-2,zoompan=z='min(zoom+0.006,1.3)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=36:s=480x600:fps=12,format=yuv420p",
      "-c:v",
      "libx264",
      "-threads",
      "2",
      path,
    ]);
    const v = await asset(
      store,
      actor,
      new File([new Uint8Array(await readFile(path))], "item.mp4", {
        type: "video/mp4",
      }),
    );
    const video = await submit(sound ? "Cotton " + nonce + "\n၅သောင်း" : "", [
      v.id,
    ]);
    await processOne();
    const [{ units }] = await query(
      "select units from import_usage where job=$1",
      [video.id],
    );
    assert(units.frames >= 2);
    assert.equal(units.seconds > 0, sound);
    console.log(
      "Video fixture",
      sound
        ? process.env.IMPORT_SPEECH_FILE
          ? "speech fixture"
          : "synthetic tone"
        : "silent",
      units,
    );
  }
  const chat = randomInt(10000000, 99999999),
    messages: string[] = [];
  let seq = randomInt(1, 1e9);
  const transport: Transport = {
    send: async (_, text) => messages.push(text),
    download: async (key) =>
      new Uint8Array(
        await sharp(await bytes(Number(key)))
          .jpeg()
          .toBuffer(),
      ),
  };
  const message = (input: object, update = ++seq) =>
    receive(
      {
        update_id: update,
        message: {
          chat: { id: chat, type: "private" },
          from: { id: chat, is_bot: false },
          ...input,
        },
      },
      hook,
    );
  const tick = async () => {
    await query(
      "UPDATE telegram_events SET due=now() WHERE chat=$1 AND state IN ('queued','waiting')",
      [chat],
    );
    assert(await deliver(transport, chat));
  };
  await assert.rejects(receive({}, "invalid"));
  await send({ action: "disconnect" });
  await message({ text: "ignored" });
  const pair = await send({ action: "pair" });
  const linkStart = {
    text: "/start " + new URL(pair.link).searchParams.get("start"),
  };
  await message(linkStart);
  await tick();
  await message(linkStart);
  await send({ action: "confirm" });
  await assert.rejects(send({ action: "confirm" }));
  for (const album of [false, true]) {
    const one = {
      photo: [{ file_id: "2" }],
      caption: "Jasmine " + nonce + "\n35k",
      media_group_id: album ? nonce : undefined,
    };
    await message(one);
    await message(one, seq);
    if (album)
      await message({ photo: [{ file_id: "4" }], media_group_id: nonce });
    await tick();
    await processOne();
    await tick();
    const summary = messages.at(-1)!;
    assert(summary.includes("/manage/imports?id="));
    const j = await get(summary.split("?id=")[1]);
    assert.equal(j.media.length, album ? 2 : 1);
    assert.equal(j.suggestions.items[0].price, 35000);
    if (!album) await send({ ...draft, id: j.id, media: j.media });
  }
  await message({
    text: "၄၂၀၀၀",
    reply_to_message: { message_id: messages.length },
  });
  await tick();
  await processOne();
  await tick();
  assert(messages.at(-1)?.includes("42000 MMK"));
  assert.equal(messages.length, 4);
  assert.equal(
    (
      await query("SELECT count(*) n FROM telegram_events WHERE chat=$1", [
        chat,
      ])
    )[0].n,
    "5",
  );
  console.log(
    "Telegram emulator",
    messages.at(-1)?.replace(/https:.*/, "[authenticated store link]"),
  );
  for (const [error, expected] of [
    [{ status: 429 }, "rate"],
    [Error("timeout"), "uncertain"],
    [null, "uncertain"],
  ] as const) {
    const job = await submit(randomUUID(), [img.id]);
    await processOne({
      async extract() {
        if (error) throw error;
        return {
          ...(await mock.extract((await settings()).cfg, "", {
            images: [],
            frames: 0,
            seconds: 0,
            partial: false,
          })),
          result: {} as never,
        };
      },
    });
    assert.equal((await get(job.id)).warning, expected);
    await send({ action: "manual", id: job.id });
    assert.deepEqual((await get(job.id)).media, [img.id]);
  }
  const revoked = await submit("Revocation " + nonce);
  try {
    await processOne({
      async extract(...args) {
        await query(
          "UPDATE store_memberships SET status='SUSPENDED' WHERE store_id=$1 AND user_id=$2",
          [store.id, actor],
        );
        return mock.extract(...args);
      },
    });
  } finally {
    await query(
      "UPDATE store_memberships SET status='ACTIVE' WHERE store_id=$1 AND user_id=$2",
      [store.id, actor],
    );
  }
  assert.equal((await get(revoked.id)).state, "failed");
  const [{ total }] = await query(
    "select coalesce(sum(estimated),0) total from import_usage where created>=date_trunc('month',now())",
  );
  await configure(actor, { ...local, monthly: +total + 2000 }, {});
  const race = await Promise.all(
    Array.from({ length: 10 }, () => submit("Quota " + randomUUID())),
  );
  await Promise.all(race.map(() => processOne()));
  const results = await Promise.all(race.map((j) => get(j.id)));
  assert.equal(results.filter((j) => j.state === "budget").length, 8);
  console.log(
    "Passed revoked membership, rate limit, timeout, invalid response, 2/10 budget admission",
  );
  const [usage] = await query(
    "select count(*) n from import_usage where actor=$1 AND created>=date_trunc('month',now())",
    [actor],
  );
  await configure(actor, { ...local, quota: Number(usage.n) + 1 }, {});
  const limited = await Promise.all(
    Array.from({ length: 6 }, () => submit("Merchant " + randomUUID())),
  );
  await Promise.all(limited.map(() => processOne()));
  assert.equal(
    (await Promise.all(limited.map((j) => get(j.id)))).filter(
      (j) => j.state === "budget",
    ).length,
    5,
  );
  console.log("Merchant quota admitted one of six");
  await configure(actor, { ...local, backlog: 1 }, {});
  const first = await submit("Queue " + nonce),
    second = await submit("Queue two " + nonce);
  assert.equal(second.state, "busy");
  await send({ action: "cancel", id: first.id });
  await query(
    "update product_imports set expires=now()-interval '1 second' where id=$1",
    [second.id],
  );
  await maintain();
  await assert.rejects(get(second.id));
  await configure(actor, { ...local, enabled: false }, {});
  await assert.rejects(submit("Disabled"));
  assert((await list(store.id, "web", {})).products.length);
  await configure(actor, local, {});
  const times: number[] = [],
    start = performance.now();
  const jobs = await Promise.all(
    Array.from({ length: 60 }, (_, i) =>
      submit("Batch " + nonce + " " + i + "\n35k"),
    ),
  );
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      for (let i = 0; i < 12; i++) {
        const before = performance.now();
        assert(await processOne());
        times.push(performance.now() - before);
      }
    }),
  );
  const elapsed = performance.now() - start;
  const [stats] = await query(
    "SELECT count(*) n,sum(attempts) attempts,sum(estimated) cost,percentile_cont(0.5) within group(order by extract(epoch from u.created-j.created)*1000) median,percentile_cont(0.95) within group(order by extract(epoch from u.created-j.created)*1000) p95 FROM product_imports j JOIN import_usage u ON u.job=j.id WHERE j.id=ANY($1) AND j.state='review'",
    [jobs.map((j) => j.id)],
  );
  assert.equal(stats.n, "60");
  times.sort((a, b) => a - b);
  console.log({
    stats,
    elapsed,
    perSecond: 60000 / elapsed,
    processing: [times[29], times[56]],
    peakKiB: process.resourceUsage().maxRSS,
  });
}
try {
  await run();
} finally {
  await configure(actor, local, {});
  await rm(temp, { recursive: true, force: true });
  await pool.end();
}
