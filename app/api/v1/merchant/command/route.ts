import { randomUUID } from "node:crypto";
import { z } from "zod";
import { pool } from "@/lib/db";
import { identity, liveStore } from "@/lib/mobile/configuration";
import { authenticate } from "@/lib/mobile/sessions";
import { enabled, matchesHost } from "@/lib/mobile/origin";
import { ApiError, codes, check } from "@/lib/mobile/contracts";
import {
  nativeDomain,
  nativeRequests,
  nativeResults,
} from "@/lib/mobile/merchant";
import { business } from "@/lib/business/service";
import { transaction, manage, authorizeStore } from "@/lib/commerce/stores";
import { run } from "@/lib/orders/service";
import { access, execute } from "@/lib/catalogue/service";
import { list } from "@/lib/catalogue/read";
import { media, maxBytes, upload } from "@/lib/catalogue/media";
import * as jobs from "@/lib/imports/jobs";
import { rateLimit } from "@/lib/auth";
export async function POST(req: Request) {
  const h = req.headers,
    meta = { apiVersion: "v1", requestId: randomUUID() },
    headers = {
      "Cache-Control": "private, no-store",
      "X-Request-Id": meta.requestId,
    };
  try {
    check(
      enabled() &&
        process.env.MERCHANT_APP_ENABLED === "true" &&
        matchesHost(h.get("host")),
      "API_DISABLED",
    );
    check(
      !["cookie", "origin", "x-cart-token"].some((k) => h.has(k)),
      "PERMISSION_DENIED",
    );
    const app = await identity(
      pool,
      z.uuid().parse(h.get("x-application-id")),
      z.coerce.number().int().positive().parse(h.get("x-native-build")),
    );
    check(
      app.platform === "ANDROID" &&
        app.audience === "MERCHANT" &&
        !app.store_id &&
        app.identifier === "online.zaysine.merchant",
      "PERMISSION_DENIED",
    );
    const { user } = await authenticate(app, h.get("authorization"));
    check(user === h.get("x-merchant-account"), "PERMISSION_DENIED");
    const store = await liveStore(
        pool,
        z.uuid().parse(h.get("x-merchant-store")),
      ),
      key = z.uuid().parse(h.get("idempotency-key"));
    const domain = nativeDomain.parse(h.get("x-merchant-service")) as
      keyof typeof nativeRequests | "upload" | "attachment";
    const uploadMode = domain === "upload" || domain === "attachment",
      size = Number(h.get("content-length"));
    check(
      size > 0 && size <= (uploadMode ? maxBytes() : 600000),
      "INVALID_REQUEST",
    );
    await transaction(user, (db) => authorizeStore(db, store, user, false));
    if (uploadMode) await rateLimit("merchant-media:" + user, 60, 60);
    const body = uploadMode ? null : await req.json();
    const action = uploadMode ? "file" : z.string().max(40).parse(body?.action);
    async function handle() {
      if (domain === "upload" || domain === "attachment") {
        const type = h.get("content-type") || "";
        check(
          /^(image\/(webp|jpeg|png)|video\/(mp4|webm|quicktime))$/.test(type),
          "INVALID_REQUEST",
        );
        const file = new File([await req.arrayBuffer()], "media", { type });
        return domain === "attachment"
          ? jobs.asset(store, user, file)
          : upload(store, user, file, { crop: h.get("x-square") === "1" });
      }
      check(
        h.get("content-type")?.split(";")[0] === "application/json",
        "INVALID_REQUEST",
      );
      switch (domain) {
        case "estimate":
          return business(store, user, key, body, true);
        case "business":
          return business(store, user, key, body);
        case "orders":
          return run(
            { store, user, merchant: true, channel: "web", guest: key },
            key,
            nativeRequests.orders.parse(body),
          );
        case "catalogue":
          return execute(store, user, key, body);
        case "imports": {
          const cmd = nativeRequests.imports.parse(body);
          return cmd.action === "history"
            ? jobs.history(store, user, cmd.id)
            : jobs.command(store, user, cmd, "android");
        }
        case "store": {
          const cmd = nativeRequests.store.parse(body);
          const result = await manage(store, user, cmd);
          if (cmd.action !== "read") return { ok: true };
          return {
            store: result.store,
            permissions: result.auth.permissions,
            members:
              result.auth.role === "OWNER"
                ? (await manage(store, user, { action: "members" })).rows
                : [],
          };
        }
        case "preview": {
          const { id } = nativeRequests.preview.parse(body);
          await transaction(user, async (db) => {
            const { m } = await authorizeStore(db, store, user, false);
            if (!["OWNER", "MANAGER"].includes(m.role))
              check(
                m.role === "STAFF" &&
                  (
                    await db.query(
                      "select 1 from business_access a join shop_products p on p.store_id=a.store_id where a.store_id=$1 and a.member=$2 and a.preset='cashier' and p.approved and p.status='published' and $3=any(p.media)",
                      [store.id, m.id, id],
                    )
                  ).rowCount,
                "PERMISSION_DENIED",
              );
          });
          return {
            image: Buffer.from(
              await media(store.id, id, "manage", "card"),
            ).toString("base64"),
          };
        }
        case "products":
        case "movements":
          return transaction(user, async (db) => {
            await access(db, store, user, false);
            if (domain === "movements")
              return (
                await db.query(
                  "select kind,quantity,reason,balance,created from shop_movements where store_id=$1 and variant=$2 order by created desc limit 50",
                  [store.id, nativeRequests.movements.parse(body).id],
                )
              ).rows;
            return list(
              store.id,
              "manage",
              nativeRequests.products.parse(body),
              db,
            );
          });
      }
    }
    const data = await handle();
    const contract = nativeResults[domain + "." + action];
    if (contract && !contract.safeParse(data).success)
      throw new ApiError("INTERNAL_ERROR");
    return Response.json({ meta, data }, { headers });
  } catch (e) {
    const reason = e instanceof Error ? e.message.toLowerCase() : "";
    const status =
      e instanceof ApiError
        ? codes[e.code]
        : reason === "denied"
          ? 403
          : ["missing", "disabled"].includes(reason)
            ? 404
            : ["stock", "conflict", "changed", "transition"].includes(reason)
              ? 409
              : e instanceof z.ZodError ||
                  e instanceof SyntaxError ||
                  /^(invalid|limit|reason|amount|payment|phone|confirm|discount|dates|duplicate|tender|address|incomplete|media|quota|expired|busy|category|variant|price|insufficient)$/.test(
                    reason,
                  )
                ? 400
                : 503;
    const code =
      e instanceof ApiError
        ? e.code
        : status === 503
          ? "SERVICE_UNAVAILABLE"
          : status === 403
            ? "PERMISSION_DENIED"
            : e instanceof z.ZodError || e instanceof SyntaxError
              ? "INVALID_REQUEST"
              : reason.toUpperCase();
    return Response.json({ error: { code }, meta }, { status, headers });
  }
}
