import { createHash, randomBytes } from "node:crypto";
import { transaction, type Store } from "../commerce/stores";
import { access, executeIn } from "../catalogue/service";
import { upload } from "../catalogue/media";
import { maxVariants, requireValue as check } from "../catalogue/model";
import { query } from "../db";
import { action, extraction, gate, type Item } from "./schema";
import { settings, active, telegramEnabled } from "./settings";
import { parseCaption } from "./parser";
const hash = (v: string | Buffer) =>
  createHash("sha256").update(v).digest("hex");
export async function asset(store: Store, actor: string, file: File) {
  const { cfg } = await settings();
  check(active(cfg) && file.size <= cfg.mb * 1048576);
  await transaction(actor, (db) => access(db, store, actor, false));
  const digest = hash(Buffer.from(await file.arrayBuffer()));
  const [old] = await query(
    "SELECT m.id,m.video FROM import_assets a JOIN shop_media m ON a.media=m.id WHERE a.store_id=$1 AND a.actor=$2 AND digest=$3 LIMIT 1",
    [store.id, actor, digest],
  );
  if (old) return old;
  const m = await upload(store, actor, file, {});
  await query("INSERT INTO import_assets VALUES($1,$2,$3,$4)", [
    store.id,
    actor,
    m.id,
    digest,
  ]);
  return m;
}
export async function history(store: Store, actor: string, id?: string) {
  check(gate());
  const { cfg } = await settings();
  return transaction(actor, async (db) => {
    await access(db, store, actor, false);
    const one = async (sql: string, params: unknown[] = [store.id, actor]) =>
      (await db.query(sql, params)).rows[0];
    const link = await one(
      "SELECT chat::text,pending::text,active FROM telegram_links WHERE store_id=$1 AND actor=$2",
    );
    const jobs = (
      await db.query(
        "SELECT id,state,source,created,warning,left(caption,60) title FROM product_imports WHERE store_id=$1 AND actor=$2 AND expires>now() ORDER BY created DESC LIMIT 40",
        [store.id, actor],
      )
    ).rows;
    const job = id
      ? await one(
          "SELECT j.id,j.state,j.caption,j.reference,j.media,j.source,j.suggestions,j.corrections,j.warning,j.match_id,(SELECT provider FROM import_usage WHERE job=j.id ORDER BY id DESC LIMIT 1) provider FROM product_imports j WHERE id=$1 AND store_id=$2 AND actor=$3 AND expires>now()",
          [id, store.id, actor],
        )
      : undefined;
    if (id) check(job, "missing");
    if (job) {
      job.drafts = (
        await db.query(
          "SELECT product,slot FROM import_drafts WHERE job=$1 AND product IS NOT NULL",
          [id],
        )
      ).rows;
      job.match = await one(
        "SELECT id,revision,data->>'name' name,data->>'price' price FROM shop_products WHERE id=$1 AND store_id=$2",
        [job.match_id, store.id],
      );
    }
    return {
      enabled: active(cfg),
      telegram: telegramEnabled(cfg),
      simulation: cfg.provider === "simulation",
      link,
      jobs,
      job,
    };
  });
}
function attributes(p: Item) {
  return Object.fromEntries([
    ...p.attributes.map((a) => [a.key, a.value]),
    ...Object.entries({
      brand: p.brand,
      material: p.material,
      style: p.style,
      model: p.model,
      volume: p.volume,
      weight: p.weight,
      pack: p.pack,
    }).filter(([, v]) => v),
  ]);
}
export async function command(
  store: Store,
  actor: string,
  input: unknown,
  channel = "web",
) {
  check(gate());
  const c = action.parse(input),
    { cfg } = await settings(),
    s = store.id;
  return transaction(actor, async (db, audit) => {
    await access(db, store, actor, true);
    const rows = async (sql: string, args: unknown[]) =>
      (await db.query(sql, args)).rows;
    await audit(s, "import." + c.action, "id" in c ? c.id : s);
    if (channel === "telegram") check(telegramEnabled(cfg));
    if (c.action === "submit") {
      check(!c.reference || !new URL(c.reference).port);
      check(
        active(cfg) &&
          c.caption.length <= cfg.characters &&
          (c.caption.trim() || c.media.length || c.reference),
      );
      const files = await rows(
        "SELECT media,digest FROM import_assets WHERE store_id=$1 AND actor=$2 AND media=ANY($3) ORDER BY digest",
        [s, actor, c.media],
      );
      check(files.length === c.media.length);
      const fp = hash(
        JSON.stringify([
          c.caption.trim(),
          c.reference,
          files.map((f) => f.digest),
        ]),
      );
      const [old] = await rows(
        "SELECT id,state FROM product_imports WHERE store_id=$1 AND actor=$2 AND fingerprint=$3",
        [s, actor, fp],
      );
      if (old && old.state !== "cancelled") return { ...old, duplicate: true };
      if (old)
        await rows(
          "UPDATE product_imports SET fingerprint=id::text WHERE id=$1",
          [old.id],
        );
      const [match] = await rows(
        "SELECT id FROM product_imports WHERE store_id=$1 AND actor=$2 AND ((reference<>'' AND reference=$3) OR media && $4) AND state<>'cancelled' ORDER BY created DESC LIMIT 1",
        [s, actor, c.reference, c.media],
      );
      const [size] = await rows(
        "SELECT count(*) n FROM product_imports WHERE store_id=$1 AND state IN ('queued','processing')",
        [s],
      );
      const state =
        !c.caption.trim() && !files.length
          ? "clarify"
          : size.n >= cfg.backlog
            ? "busy"
            : "queued";
      const [job] = await rows(
        "INSERT INTO product_imports(store_id,actor,hostname,source,fingerprint,caption,reference,media,state,corrections) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id,state",
        [
          s,
          actor,
          store.hostname,
          channel,
          fp,
          c.caption,
          c.reference,
          c.media,
          state,
          { similar: match?.id },
        ],
      );
      return job;
    }
    if (c.action === "pair") {
      check(telegramEnabled(cfg));
      const token = randomBytes(24).toString("base64url");
      await rows(
        "INSERT INTO telegram_links(store_id,actor,token,expires) VALUES($1,$2,$3,now()+interval '10 minutes') ON CONFLICT(store_id,actor) DO UPDATE SET token=excluded.token,pending=null,expires=excluded.expires",
        [s, actor, hash(token)],
      );
      return { link: "https://t.me/" + cfg.bot + "?start=" + token };
    }
    if (c.action === "disconnect" || c.action === "revoke") {
      await rows(
        c.action === "disconnect"
          ? "DELETE FROM telegram_links WHERE store_id=$1 AND actor=$2"
          : "UPDATE telegram_links SET token=null,pending=null WHERE store_id=$1 AND actor=$2",
        [s, actor],
      );
      return {};
    }
    if (c.action === "confirm") {
      check(telegramEnabled(cfg));
      const [link] = await rows(
        "SELECT pending FROM telegram_links WHERE store_id=$1 AND actor=$2 AND pending IS NOT NULL AND expires>now() FOR UPDATE",
        [s, actor],
      );
      check(link);
      await rows("UPDATE telegram_links SET active=false WHERE chat=$1", [
        link.pending,
      ]);
      await rows(
        "UPDATE telegram_links SET chat=pending,pending=null,active=true,consent=true WHERE store_id=$1 AND actor=$2",
        [s, actor],
      );
      return {};
    }
    if (!("id" in c)) throw Error("invalid");
    const [j] = await rows(
      "SELECT * FROM product_imports WHERE store_id=$1 AND actor=$2 AND id=$3 AND expires>now() FOR UPDATE",
      [s, actor, c.id],
    );
    check(j, "missing");
    if (c.action === "delete") {
      await rows("DELETE FROM product_imports WHERE id=$1", [j.id]);
      return {};
    }
    check(j.state !== "cancelled", "conflict");
    if (c.action === "separate") {
      const [newJob] = await rows(
        "INSERT INTO product_imports(store_id,actor,hostname,source,fingerprint,caption,reference,media,state,suggestions) SELECT store_id,actor,hostname,source,$2,caption,reference,media,'review',suggestions FROM product_imports WHERE id=$1 AND suggestions IS NOT NULL ON CONFLICT(store_id,actor,fingerprint) DO UPDATE SET fingerprint=excluded.fingerprint RETURNING id",
        [j.id, hash(j.id + "separate")],
      );
      check(newJob);
      return newJob;
    }
    if (c.action === "draft") {
      const [done] = await rows(
        "SELECT product FROM import_drafts WHERE job=$1 AND slot=$2",
        [j.id, c.slot],
      );
      if (done) return done;
      check(
        ["review", "clarify", "completed", "manual"].includes(j.state),
        "conflict",
      );
      const items = extraction.parse(j.suggestions).items,
        p = items[c.slot];
      check(p && c.media.every((id) => j.media.includes(id)));
      const price = c.price === undefined ? p.price : c.price;
      const list = c.merge
        ? items.map((i) => ({ label: i.name, price: i.price }))
        : p.variants;
      check(list.length <= maxVariants());
      const variants = list.map((v) => ({
        label: v.label,
        price: v.price,
        availability: "sold",
        options: Object.fromEntries(
          [
            ["Colour", p.colour.find((x) => v.label.split(" ").includes(x))],
            ["Size", p.size.find((x) => v.label.split(" ").includes(x))],
            ["Option", v.label],
          ].filter(([, v]) => v),
        ),
      }));
      const [slot] = await rows(
        "INSERT INTO import_drafts(job,slot) VALUES($1,$2) RETURNING command",
        [j.id, c.slot],
      );
      const [receipt] = (await executeIn(
        db,
        audit,
        store,
        actor,
        slot.command,
        {
          action: "save",
          publish: false,
          product: {
            name: c.name ?? p.name,
            price: price || 0,
            original:
              price && p.original && p.original > price ? p.original : null,
            description: c.description ?? p.description,
            attributes: attributes(p),
            tags: p.tags,
            media: c.media,
            variants: variants.length ? variants : [{ availability: "sold" }],
            source: { type: "import", reference: j.id },
          },
        },
      )) as { id: string }[];
      await rows(
        "UPDATE import_drafts SET product=$3 WHERE job=$1 AND slot=$2",
        [j.id, c.slot, receipt.id],
      );
      await rows(
        "UPDATE product_imports SET state='completed',corrections=corrections||$2 WHERE id=$1",
        [j.id, { [c.slot]: c }],
      );
      return { product: receipt.id };
    }
    if (c.action === "cancel") {
      await rows(
        "UPDATE product_imports SET state='cancelled',lease=null WHERE id=$1",
        [j.id],
      );
      return {};
    }
    if (c.action === "manual") {
      check(j.state !== "completed", "conflict");
      await rows(
        "UPDATE product_imports SET state='manual',lease=null,suggestions=$2 WHERE id=$1",
        [j.id, parseCaption("", 1)],
      );
      return { id: j.id };
    }
    check(
      active(cfg) && !["processing", "queued", "completed"].includes(j.state),
      "conflict",
    );
    if (c.action === "clarify")
      check(
        c.caption.trim() &&
          j.caption.length + c.caption.length + 1 <= cfg.characters,
      );
    else if (c.action === "retry")
      check(
        ["busy", "failed", "budget"].includes(j.state) &&
          j.attempts <= cfg.retries,
      );
    else check(c.action === "regenerate" && j.suggestions);
    await rows(
      "UPDATE product_imports SET state='queued',due=now(),warning=null,corrections=corrections||$2 WHERE id=$1",
      [
        j.id,
        c.action === "clarify"
          ? { clarification: c.caption, regenerate: false }
          : { regenerate: c.action === "regenerate" },
      ],
    );
    return { id: j.id };
  });
}
