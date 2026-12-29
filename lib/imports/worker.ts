import { query } from "../db";
import { resolve, transaction, type Store } from "../commerce/stores";
import { access } from "../catalogue/service";
import { requireValue as check } from "../catalogue/model";
import { extraction, gate, config, type Config } from "./schema";
import { active, settings, telegramEnabled } from "./settings";
import { client, openai, mock, type Provider } from "./provider";
import { analyse, type Input } from "./analysis";
import type { QueryResultRow } from "pg";
export async function reserve(
  c: Config,
  actor: string,
  media: Input,
  job?: QueryResultRow,
  store?: Store,
) {
  const cost =
    c.textCost +
    media.images.length * c.imageCost +
    media.seconds * c.secondCost;
  return transaction(actor, async (db) => {
    if (job && store) {
      if (job.source === "telegram")
        check(
          (
            await db.query(
              "SELECT 1 FROM telegram_links WHERE store_id=$1 AND actor=$2 AND chat IS NOT NULL AND consent",
              [store.id, actor],
            )
          ).rowCount,
          "denied",
        );
      await access(db, store, actor, false);
      check(
        (
          await db.query(
            "SELECT 1 FROM product_imports WHERE id=$1 AND lease=$2 AND state='processing' FOR UPDATE",
            [job.id, job.lease],
          )
        ).rowCount,
      );
    }
    const row = (
      await db.query("SELECT settings FROM import_config FOR UPDATE")
    ).rows[0];
    check(
      active(c) &&
        JSON.stringify(config.parse(row.settings)) === JSON.stringify(c),
      "disabled",
    );
    const [usage] = (
      await db.query(
        "SELECT coalesce(sum(estimated),0) AS monthly,coalesce(sum(estimated) FILTER(WHERE created>=date_trunc('day',now())),0) AS daily,count(*) FILTER(WHERE actor=$1) merchant FROM import_usage WHERE created>=date_trunc('month',now())",
        [actor],
      )
    ).rows;
    check(
      +usage.monthly + cost <= c.monthly &&
        +usage.daily + cost <= c.daily &&
        +usage.merchant < c.quota,
      "budget",
    );
    return (
      await db.query(
        "INSERT INTO import_usage(job,store_id,actor,provider,model,quote,units,estimated,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'reserved') RETURNING id",
        [
          job?.id,
          store?.id,
          actor,
          c.provider,
          media.images.length ? c.vision : c.text,
          c.quote,
          {
            images: media.images.length,
            frames: media.frames,
            seconds: media.seconds,
            speech: media.seconds ? c.speech : null,
          },
          cost,
        ],
      )
    ).rows[0].id;
  });
}
export async function processOne(testProvider?: Provider) {
  if (!gate()) return false;
  const { cfg: c, secret } = await settings();
  if (!active(c)) return false;
  // Expired leases with potentially billed requests require explicit reconciliation.
  await query(
    "UPDATE product_imports j SET state='failed',warning='uncertain',lease=null WHERE state='processing' AND due<now() AND EXISTS(SELECT FROM import_usage WHERE job=j.id AND status='reserved')",
  );
  const [j] = await query(
    "UPDATE product_imports SET state='processing',attempts=attempts+1,lease=gen_random_uuid(),due=now()+interval '8 minutes' WHERE id=(SELECT id FROM product_imports WHERE state IN ('queued','processing') AND due<=now() AND expires>now() ORDER BY due FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING id,actor,store_id,hostname,lease,source,attempts",
  );
  if (!j) return false;
  let usage: string | undefined;
  try {
    const store = await resolve(j.hostname);
    check(store && store.id === j.store_id, "denied");
    const data = await transaction(j.actor, async (db) => {
      await access(db, store, j.actor, false);
      if (j.source === "telegram")
        check(
          telegramEnabled(c) &&
            (
              await db.query(
                "SELECT 1 FROM telegram_links WHERE store_id=$1 AND actor=$2 AND chat IS NOT NULL AND consent",
                [store.id, j.actor],
              )
            ).rowCount,
          "denied",
        );
      const [d] = (
        await db.query(
          "SELECT * FROM product_imports WHERE id=$1 AND lease=$2",
          [j.id, j.lease],
        )
      ).rows;
      check(d);
      const files = (
        await db.query<{ id: string; video: boolean }>(
          "SELECT id,video FROM shop_media WHERE store_id=$1 AND actor=$2 AND id=ANY($3) ORDER BY array_position($3,id)",
          [store.id, j.actor, d.media],
        )
      ).rows;
      check(files.length === d.media.length);
      return { ...d, files };
    });
    const input = await analyse(store.id, data.files, c);
    const caption = [data.caption, data.corrections.clarification]
      .filter(Boolean)
      .join("\n")
      .slice(0, c.characters);
    const provider =
      testProvider ||
      (c.provider === "simulation" ? mock : openai(client(c, secret("ai"))));
    usage = await reserve(c, j.actor, input, j, store);
    const out = await provider.extract(c, caption, input);
    const result = extraction.parse(out.result);
    check(result.items.length <= c.products);
    if (
      data.corrections.clarification &&
      /^\d{1,12}$/.test(data.corrections.clarification) &&
      result.items.length === 1 &&
      !data.corrections.regenerate
    ) {
      const confirmed = Number(data.corrections.clarification);
      if (confirmed > 0) {
        const item = result.items[0];
        item.price = confirmed;
        item.currency = "MMK";
        item.conflicts = item.conflicts.filter((v) => v !== "price");
        item.missing = item.missing.filter((v) => v !== "price");
      }
    }
    if (data.corrections.regenerate && data.suggestions) {
      const prior = extraction.parse(data.suggestions);
      prior.items.forEach((v, i) => {
        v.description = result.items[i]?.description || v.description;
      });
      Object.assign(result, prior);
    }
    const receipt = usage;
    await transaction(j.actor, async (db) => {
      await access(db, store, j.actor, true);
      await db.query(
        "UPDATE import_usage SET status='processed',units=units||$2 WHERE id=$1",
        [receipt, { tokens: out.tokens }],
      );

      const name = result.items[0].name;
      await db.query(
        "UPDATE product_imports SET state=$3,suggestions=$4,warning=$5,lease=null,match_id=(SELECT id FROM shop_products WHERE store_id=$6 AND (($7<>'' AND lower(data->>'name')=lower($7)) OR media && $8) ORDER BY updated DESC LIMIT 1) WHERE id=$1 AND lease=$2 AND state='processing'",
        [
          j.id,
          j.lease,
          result.items.some((p) => !p.price || !p.name || p.conflicts.length)
            ? "clarify"
            : "review",
          result,
          out.partial ? "partial" : null,
          store.id,
          name,
          data.media,
        ],
      );
    });
  } catch (e) {
    const code = e instanceof Error ? e.message : "";
    const limited = (e as { status?: number })?.status === 429;
    const reason = limited
      ? "rate"
      : code === "budget"
        ? "budget"
        : code.toLowerCase() === "denied"
          ? "denied"
          : usage
            ? "uncertain"
            : "unavailable";
    const retry = !usage && reason === "unavailable" && j.attempts <= c.retries;
    if (usage)
      await query(
        "UPDATE import_usage SET status='uncertain' WHERE id=$1 AND status='reserved'",
        [usage],
      );
    await query(
      "UPDATE product_imports SET state=$3,warning=$4,lease=null,due=now()+$5*interval '1 second' WHERE id=$1 AND lease=$2",
      [
        j.id,
        j.lease,
        retry ? "queued" : reason === "budget" ? "budget" : "failed",
        reason,
        2 ** Math.min(5, j.attempts),
      ],
    );
  }
  return true;
}
export async function maintain() {
  await query("UPDATE import_config SET heartbeat=now()");
  await query("DELETE FROM product_imports WHERE expires<now()");
  await query(
    "DELETE FROM telegram_events WHERE created<now()-interval '30 days'",
  );
  await query(
    "UPDATE telegram_links SET pending=null,token=null WHERE expires<now() AND (pending IS NOT NULL OR token IS NOT NULL)",
  );
}
