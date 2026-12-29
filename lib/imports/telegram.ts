import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { query } from "../db";
import { transaction, resolve } from "../commerce/stores";
import { access } from "../catalogue/service";
import { requireValue as check } from "../catalogue/model";
import { command, asset, history } from "./jobs";
import { settings, telegramEnabled } from "./settings";
import { simulation } from "./schema";
const digest = (s: string) => createHash("sha256").update(s).digest();
const file = z.object({
  file_id: z.string().max(512),
  file_size: z.int().optional(),
  mime_type: z.string().optional(),
});
const update = z.object({
  update_id: z.int(),
  message: z.object({
    chat: z.object({ id: z.int(), type: z.literal("private") }),
    from: z.object({ id: z.int(), is_bot: z.literal(false) }),
    text: z.string().max(4096).optional(),
    caption: z.string().max(4096).optional(),
    photo: z.array(file).optional(),
    document: file.optional(),
    video: file.optional(),
    media_group_id: z.string().max(100).optional(),
    reply_to_message: z.object({ message_id: z.int() }).optional(),
  }),
});
export async function receive(input: unknown, token: string) {
  const { cfg, secret } = await settings();
  check(
    telegramEnabled(cfg) &&
      timingSafeEqual(digest(token), digest(secret("hook"))),
    "denied",
  );
  const parsed = update.safeParse(input);
  if (!parsed.success) return;
  const { message: m, update_id: id } = parsed.data,
    chat = m.chat.id;
  if (chat !== m.from.id) return;
  const start = m.text?.match(/^\/start ([\w-]{32})$/);
  const [link] = await query(
    start
      ? "SELECT * FROM telegram_links WHERE token=$1 AND expires>now()"
      : "SELECT * FROM telegram_links WHERE chat=$1 AND active AND consent",
    [start ? digest(start[1]).toString("hex") : chat],
  );
  if (!link) return;
  const store = await shop(link.store_id);
  await transaction(link.actor, async (db) => {
    await access(db, store, link.actor, true);
    const f = m.photo?.at(-1) || m.video || m.document;
    const payload = {
      text: start ? "/paired" : m.text || m.caption || "",
      file: f,
      type: m.photo ? "image/jpeg" : m.video ? "video/mp4" : f?.mime_type,
      reply: m.reply_to_message?.message_id,
    };
    const inserted = await db.query(
      "INSERT INTO telegram_events(update_id,chat,store_id,actor,payload,album,due,state) VALUES($1,$2,$3,$4,$5,$6,now()+$7*interval '1 second','queued') ON CONFLICT DO NOTHING",
      [
        id,
        chat,
        store.id,
        link.actor,
        payload,
        m.media_group_id,
        m.media_group_id ? 4 : 0,
      ],
    );
    if (!inserted.rowCount) return;
    if (start)
      check(
        (
          await db.query(
            "UPDATE telegram_links SET token=null,pending=$2 WHERE token=$1 AND expires>now()",
            [link.token, chat],
          )
        ).rowCount,
      );
    if (m.media_group_id)
      await db.query(
        "UPDATE telegram_events SET due=now()+interval '4 seconds' WHERE state='queued' AND chat=$1 AND album=$2 AND store_id=$3",
        [chat, m.media_group_id, store.id],
      );
  });
}
async function shop(id: string) {
  const [domain] = await query(
    "SELECT hostname FROM store_domains WHERE store_id=$1 AND active ORDER BY is_primary DESC LIMIT 1",
    [id],
  );
  const store = domain && (await resolve(domain.hostname));
  check(store && store.id === id, "denied");
  return store;
}
export function bot(token: string) {
  const base = "https://api.telegram.org/";
  const call = async (method: string, body: object = {}) => {
    const r = await fetch(base + "bot" + token + "/" + method, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    check(r.ok);
    const data = await r.json();
    check(data.ok);
    return data.result;
  };
  return {
    call,
    send: async (chat: string, text: string) =>
      Number(
        (
          await call("sendMessage", {
            chat_id: chat,
            text,
            link_preview_options: { is_disabled: true },
          })
        ).message_id,
      ),
    download: async (id: string, max: number) => {
      const f = await call("getFile", { file_id: id });
      check(f.file_size <= max && /^[\w/-]+\.\w+$/.test(f.file_path));
      const r = await fetch(base + "file/bot" + token + "/" + f.file_path, {
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
      check(r.ok && r.body);
      const reader = r.body.getReader(),
        buffers = [];
      let size = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > max) {
          await reader.cancel();
          throw Error("large");
        }
        buffers.push(value);
      }
      return new Uint8Array(Buffer.concat(buffers));
    },
  };
}
export type Transport = Pick<ReturnType<typeof bot>, "send" | "download">;
export async function deliver(fake?: Transport, fixtureChat?: number) {
  const { cfg: c, secret } = await settings();
  if (!telegramEnabled(c) || (!fake && c.provider === "simulation"))
    return false;
  check(!fake || simulation());
  const io = fake || bot(secret("telegram"));
  const batch = await transaction("telegram", async (db) => {
    // Serialize the short claim so two workers cannot split one album.
    await db.query("SELECT pg_advisory_xact_lock(810021)");
    const [e] = (
      await db.query(
        "SELECT * FROM telegram_events WHERE state IN ('queued','waiting') AND due<=now() AND ($1::bigint IS NULL OR chat=$1) ORDER BY due FOR UPDATE SKIP LOCKED LIMIT 1",
        [fake ? fixtureChat : null],
      )
    ).rows;
    if (!e) return [];
    const events = (
      await db.query(
        "UPDATE telegram_events SET due=now()+interval '5 minutes' WHERE update_id=$1 OR (chat=$2 AND store_id=$3 AND actor=$4 AND album=$5 AND state='queued' AND due<=now()) RETURNING *",
        [
          e.update_id,
          e.chat,
          e.store_id,
          e.actor,
          e.state === "queued" ? e.album : null,
        ],
      )
    ).rows;
    return events.sort((a, b) => a.update_id - b.update_id);
  });
  if (!batch.length) return false;
  const e = batch[0],
    chat = e.chat,
    actor = e.actor,
    s = e.store_id,
    ids = batch.map((v) => v.update_id);
  const finish = (state = "sent", payload: object = {}) =>
    query(
      "UPDATE telegram_events SET state=CASE WHEN $2='waiting' AND update_id<>$4 THEN 'grouped' ELSE $2 END,payload=$3,due=now()+interval '3 seconds' WHERE update_id=ANY($1)",
      [ids, state, payload, e.update_id],
    );
  try {
    const store = await shop(s);
    await transaction(actor, (db) => access(db, store, actor, false));
    const text = String(e.payload.text || "").trim(),
      t = (en: string, my: string) => (store.locale === "my" ? my : en);
    const url = "https://" + store.hostname + "/manage/imports";
    const reply = async (msg: string) => {
      await io.send(chat, msg);
      await finish();
    };
    if (text === "/paired") {
      await reply(
        t(
          "Confirm this chat in store management",
          "ဆိုင်စာမျက်နှာတွင် အတည်ပြုပါ",
        ) +
          " · " +
          store.display_name,
      );
      return true;
    }
    const [link] = await query(
      "SELECT * FROM telegram_links WHERE chat=$1 AND actor=$2 AND store_id=$3 AND consent",
      [chat, actor, s],
    );
    check(link);
    if (e.state === "waiting") {
      const { job } = await history(store, actor, e.payload.job);
      if (["processing", "queued"].includes(job.state)) {
        await finish("waiting", e.payload);
        return true;
      }
      const p = job.suggestions?.items[0];
      const msg = [
        c.provider === "simulation" ? "Simulation" : "",
        store.display_name,
        p?.name,
        p?.price
          ? p.price + " MMK"
          : t("Reply with price", "ဈေးနှုန်း ပြန်ပို့ပါ"),
        p?.colour.join(" "),
        p?.size.join(" "),
        t(
          "Check availability. Reply with more photos or /cancel. Review, edit and save draft",
          "လက်ကျန်စစ်ပါ။ ပုံထပ်ပို့ပါ သို့မဟုတ် /cancel ။ စစ်ဆေးပြီး သိမ်းရန်",
        ),
        url + "?id=" + job.id,
      ]
        .filter(Boolean)
        .join("\n");
      const mid = await io.send(chat, msg);
      await query(
        "INSERT INTO telegram_replies VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
        [chat, mid, job.id],
      );
      await finish();
      return true;
    }
    check(link.active);
    if (text.startsWith("/store")) {
      const stores = await query(
        "SELECT s.slug,s.id FROM telegram_links l JOIN stores s ON s.id=l.store_id WHERE l.chat=$1 AND l.consent",
        [chat],
      );
      const target = stores.find((v) => v.slug === text.split(" ")[1]);
      if (target)
        await transaction(actor, async (db) => {
          await db.query(
            "UPDATE telegram_links SET active=false WHERE chat=$1",
            [chat],
          );
          await db.query(
            "UPDATE telegram_links SET active=true WHERE chat=$1 AND store_id=$2",
            [chat, target.id],
          );
        });
      await reply(
        target ? target.slug : stores.map((v) => "/store " + v.slug).join("\n"),
      );
      return true;
    }
    if (text === "/disconnect") {
      await command(store, actor, { action: "disconnect" });
      await reply(t("Disconnected", "ဖြုတ်ပြီးပါပြီ"));
      return true;
    }
    if (text === "/drafts") {
      const { jobs } = await history(store, actor);
      await reply(
        jobs
          .slice(0, 5)
          .map((v) => url + "?id=" + v.id)
          .join("\n") || url,
      );
      return true;
    }
    if (text.startsWith("/") && text !== "/cancel") {
      await reply(
        t(
          "Send a photo, video or caption",
          "ပုံ၊ ဗီဒီယို သို့မဟုတ် စာ ပို့ပါ",
        ) +
          "\n/store /drafts /disconnect\n" +
          url,
      );
      return true;
    }
    let caption = batch
        .map((v) => v.payload.text)
        .filter(Boolean)
        .join("\n"),
      media: string[] = [],
      ref = "",
      failed = false;
    if (e.payload.reply) {
      const [r] = await query(
        "SELECT job FROM telegram_replies WHERE chat=$1 AND message=$2",
        [chat, e.payload.reply],
      );
      check(r);
      const { job } = await history(store, actor, r.job);
      if (text === "/cancel") {
        await command(store, actor, { action: "cancel", id: job.id });
        await reply(t("Cancelled", "ပယ်ဖျက်ပြီး"));
        return true;
      }
      media = job.media;
      ref = job.reference;
      if (/^[\d၀-၉,]+$/.test(caption) && !batch.some((v) => v.payload.file)) {
        const amount = caption
          .replace(/[၀-၉]/g, (d) => String(d.charCodeAt(0) - 4160))
          .replaceAll(",", "");
        await command(
          store,
          actor,
          { action: "clarify", id: job.id, caption: amount },
          "telegram",
        );
        await finish("waiting", { job: job.id });
        return true;
      }
      caption = job.caption + "\n" + caption;
    } else if (text === "/cancel") {
      await reply(
        t("Reply to a draft with /cancel", "မူကြမ်းကို /cancel ဖြင့် စာပြန်ပါ"),
      );
      return true;
    }
    if (/^https:\/\/\S+$/.test(caption)) {
      ref = caption;
      caption = "";
    }
    for (const v of batch.slice(0, 10)) {
      const { file, type } = v.payload;
      if (!file) continue;
      try {
        const max = Math.min(c.mb, c.downloadMB) * 1048576;
        check(
          (!file.file_size || file.file_size <= max) &&
            ["image/jpeg", "image/png", "image/webp", "video/mp4"].includes(
              type,
            ),
        );
        const data = await io.download(file.file_id, max);
        media.push(
          (await asset(store, actor, new File([data], "product", { type }))).id,
        );
      } catch {
        failed = true;
      }
    }
    if (failed || batch.length > 10)
      await io.send(
        chat,
        t(
          "Upload the original in your store",
          "မူရင်းဖိုင်ကို ဆိုင်တွင်တင်ပါ",
        ) +
          "\n" +
          url,
      );
    if (!media.length && !caption && !ref) {
      await finish("failed");
      return true;
    }
    const job = await command(
      store,
      actor,
      {
        action: "submit",
        caption,
        reference: ref,
        media: [...new Set(media)].slice(0, 12),
        consent: true,
      },
      "telegram",
    );
    await finish("waiting", { job: job.id });
  } catch {
    await finish("failed");
  }
  return true;
}
