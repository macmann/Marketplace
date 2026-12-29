import { randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import type { PoolClient } from "pg";
import { authorizeStore, transaction, type Store } from "../commerce/stores";
import { adjust } from "./inventory";
import {
  command,
  enabled,
  maxVariants,
  product,
  requireValue as check,
} from "./model";
export async function access(
  db: PoolClient,
  store: Store,
  actor: string,
  write: boolean,
) {
  check(enabled(), "disabled");
  const { m } = await authorizeStore(db, store, actor, write);
  check(["OWNER", "MANAGER"].includes(m.role), "denied");
  return m.role;
}
async function owns(
  db: PoolClient,
  s: string,
  media: string[],
  collections: string[],
) {
  for (const [table, ids] of [
    ["shop_media", media],
    ["shop_collections", collections],
  ] as const) {
    if (ids.length)
      check(
        (
          await db.query(
            "SELECT id FROM " + table + " WHERE store_id=$1 AND id=ANY($2)",
            [s, ids],
          )
        ).rowCount === ids.length,
        "invalid",
      );
  }
}
export async function execute(
  store: Store,
  actor: string,
  key: string,
  input: unknown,
) {
  return transaction(actor, (db, audit) =>
    executeIn(db, audit, store, actor, key, input),
  );
}
export async function executeIn(
  db: PoolClient,
  audit: (
    store: string | null,
    action: string,
    target: string,
    details?: object,
  ) => Promise<void>,
  store: Store,
  actor: string,
  key: string,
  input: unknown,
) {
  z.uuid().parse(key);
  const c = command.parse(input),
    s = store.id,
    digest = createHash("sha256").update(JSON.stringify(c)).digest("hex");

  const role = await access(db, store, actor, true);
  const {
    rows: [old],
  } = await db.query(
    "SELECT * FROM shop_commands WHERE store_id=$1 AND actor=$2 AND key=$3",
    [s, actor, key],
  );
  if (old) {
    check(old.digest === digest, "conflict");
    return old.result;
  }
  const result: object[] = [];
  async function record(id: string, data: object) {
    result.push(data);
    await db.query(
      "INSERT INTO shop_events(store_id,actor,action,snapshot) VALUES($1,$2,$3,$4)",
      [s, actor, c.action, { id, data, request: c }],
    );
    await audit(s, "catalogue." + c.action, id, { key });
  }
  async function load(id: string, revision?: number) {
    const {
      rows: [row],
    } = await db.query(
      "SELECT * FROM shop_products WHERE id=$1 AND store_id=$2 FOR UPDATE",
      [id, s],
    );
    check(row, "missing");
    check(row.revision === revision, "conflict");
    return row;
  }
  async function save(
    p: z.output<typeof product>,
    status: string,
    existing?: string,
  ) {
    const { variants, media, collections, category, ...data } = p;
    check(variants.length <= maxVariants());
    check(!p.original || p.original > p.price);
    if (status === "published")
      check(
        p.name &&
          p.price &&
          media.length &&
          variants.some((v) => v.enabled) &&
          variants.every((v) => !v.enabled || v.price !== 0),
        "incomplete",
      );
    await owns(db, s, media, collections);
    if (category)
      check(
        (
          await db.query("SELECT 1 FROM categories WHERE enabled AND id=$1", [
            category,
          ])
        ).rowCount,
      );
    if (p.channels.market)
      check(
        (
          await db.query(
            "SELECT marketplace_visible AND catalogue_opt_in IS NOT NULL AS marketplace_visible FROM stores WHERE id=$1",
            [s],
          )
        ).rows[0].marketplace_visible && category,
        "terms",
      );
    const id = existing || randomUUID();
    const values = [
      id,
      s,
      data,
      media,
      collections,
      category || null,
      status,
      actor,
    ];
    if (!existing)
      await db.query(
        `INSERT INTO shop_products(id,store_id,data,media,collections,category,status,actor,slug,published)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,CASE WHEN $7='published' THEN now() END)`,
        [
          ...values,
          (p.name
            .toLowerCase()
            .replace(/[^\p{L}\p{M}\d]+/gu, "-")
            .slice(0, 55) || "item") +
            "-" +
            id,
        ],
      );
    else
      await db.query(
        `UPDATE shop_products SET data=$3,media=$4,collections=$5,category=$6,status=$7,actor=$8,revision=revision+1,updated=now(),published=CASE WHEN $7='published' AND status<>'published' THEN now() ELSE published END WHERE id=$1 AND store_id=$2`,
        values,
      );
    const prior = (
      await db.query("SELECT * FROM shop_balance WHERE product=$1 AND active", [
        id,
      ])
    ).rows;
    const seen = new Set();
    for (const [i, v] of variants.entries()) {
      const { id: vid, initial, ...info } = v;
      check(!v.image || media.includes(v.image));
      const name = v.label.toLowerCase();
      check(!seen.has(name) && (variants.length === 1 || name));
      seen.add(name);
      if (vid) {
        const before = prior.find((r) => r.id === vid);
        check(
          before &&
            !initial &&
            !seen.has("id:" + vid) &&
            (v.tracked || !before.stock),
        );
        seen.add("id:" + vid);
        await db.query(
          "UPDATE shop_variants SET position=$2,data=$3 WHERE id=$1",
          [vid, i, info],
        );
      } else {
        const uid = randomUUID();
        await db.query(
          "INSERT INTO shop_variants(id,store_id,product,data,position) VALUES($1,$2,$3,$4,$5)",
          [uid, s, id, info, i],
        );
        if (initial)
          await adjust(db, s, actor, {
            kind: "initial",
            quantity: initial,
            reason: "Opening stock",
            variant: uid,
          });
      }
    }
    for (const v of prior)
      if (!variants.some((a) => a.id === v.id)) {
        check(!v.stock, "stock");
        await db.query("UPDATE shop_variants SET active=false WHERE id=$1", [
          v.id,
        ]);
      }
    const {
      rows: [row],
    } = await db.query(
      "SELECT id,revision,slug,status FROM shop_products WHERE id=$1",
      [id],
    );
    await record(id, row);
  }
  if (c.action === "channels") {
    check(role === "OWNER", "denied");
    const {
      rows: [r],
    } = await db.query(
      "UPDATE stores SET catalogue_web=$2,catalogue_app=$3,catalogue_opt_in=CASE WHEN $4 THEN coalesce(catalogue_opt_in,now()) END,catalogue_revision=catalogue_revision+1 WHERE id=$1 AND catalogue_revision=$5 RETURNING catalogue_revision AS revision",
      [s, c.web, c.app, c.optIn, c.revision],
    );
    check(r, "conflict");
    await record(s, r);
  } else if (c.action === "save") {
    const row = c.id ? await load(c.id, c.revision) : null;
    check(row?.status !== "archived");
    if (c.publish && row?.data.source?.type === "import")
      check(c.reviewed, "incomplete");
    if (row?.data.source?.type === "import") c.product.source = row.data.source;
    await save(
      c.product,
      c.publish
        ? "published"
        : row?.status === "published"
          ? "unpublished"
          : row?.status || "draft",
      c.id,
    );
  } else if (c.action === "adjust") {
    const r = await adjust(db, s, actor, c.move);
    await record(r.product, r);
  } else if (c.action === "collection") {
    await owns(db, s, c.cover ? [c.cover] : [], []);
    const id = c.id || randomUUID();
    const q = [id, s, c.name, c.description, c.cover, c.position, c.visible];
    const {
      rows: [r],
    } = c.id
      ? await db.query(
          "UPDATE shop_collections SET name=$3,description=$4,cover=$5,position=$6,visible=$7,revision=revision+1 WHERE id=$1 AND store_id=$2 AND revision=$8 RETURNING id,revision",
          [...q, c.revision],
        )
      : await db.query(
          "INSERT INTO shop_collections(id,store_id,name,description,cover,position,visible) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,revision",
          q,
        );
    check(r, "conflict");
    await record(id, r);
  } else
    for (const item of c.items) {
      const r = await load(item.id, item.revision),
        op = c.operation;
      check(
        op === "restore" ? r.status === "archived" : r.status !== "archived",
      );
      const variants = (
        await db.query(
          "SELECT id,data FROM shop_variants WHERE product=$1 AND active ORDER BY position",
          [r.id],
        )
      ).rows.map((v) => ({
        ...v.data,
        id: op === "duplicate" ? undefined : v.id,
        ...(["available", "sold"].includes(op) ? { availability: op } : {}),
      }));
      const p = product.parse({
        ...r.data,
        category: r.category,
        media: r.media,
        collections: r.collections,
        variants,
      });
      if (
        op === "publish" &&
        r.status !== "published" &&
        p.source.type === "import"
      )
        check(false, "incomplete");
      if (op === "duplicate") {
        p.sku = "";
        p.channels.market = false;
        for (const v of p.variants) v.sku = "";
        await save(p, "draft");
      } else {
        const status =
          op === "publish"
            ? "published"
            : op === "unpublish"
              ? "unpublished"
              : op === "restore"
                ? "draft"
                : op === "archive"
                  ? "archived"
                  : r.status;
        if (status !== "published" && p.channels.market)
          p.channels.market = false;
        await save(p, status, r.id);
      }
    }
  await db.query(
    "INSERT INTO shop_commands(store_id,actor,key,digest,result) VALUES($1,$2,$3,$4,$5)",
    [s, actor, key, digest, JSON.stringify(result)],
  );
  return result;
}
