import { type NextRequest } from "next/server";
import { currentUser, rateLimit, digest } from "@/lib/auth";
import { resolve, transaction } from "@/lib/commerce/stores";
import { matchesHost, enabled as mobile } from "@/lib/mobile/origin";
import { identity } from "@/lib/mobile/configuration";
import { pool } from "@/lib/db";
import { access, execute } from "@/lib/catalogue/service";
import { enabled, requireValue as check } from "@/lib/catalogue/model";
import { list } from "@/lib/catalogue/read";
import { upload, media, maxBytes } from "@/lib/catalogue/media";
import { z } from "zod";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
async function handle(req: NextRequest) {
  const requestId = crypto.randomUUID();
  const json = (data: unknown, status = 200) =>
    Response.json(
      { data, meta: { requestId, apiVersion: "v1" } },
      { headers, status },
    );
  try {
    check(enabled(), "missing");
    const host = req.headers.get("host"),
      params = Object.fromEntries(req.nextUrl.searchParams);
    const store = await resolve(host ?? "");
    const write = req.method === "POST",
      privateView = write || params.manage === "1";
    const user = privateView ? await currentUser() : null;
    const actor = user?.id;
    if (privateView) check(actor && store, "denied");
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0] || "local";
    await rateLimit(
      "catalogue:" + digest((actor || ip) + String(write)),
      write ? 90 : 1200,
      60,
    ).catch(() => {
      throw Error("limit");
    });
    if (write && store && actor) {
      check(
        req.headers.get("origin") ===
          (process.env.COOKIE_SECURE === "false" ? "http://" : "https://") +
            host,
        "denied",
      );
      const bytes = Number(req.headers.get("content-length"));
      const file = req.headers
        .get("content-type")
        ?.startsWith("multipart/form-data");
      check(bytes > 0 && bytes <= (file ? maxBytes() + 65536 : 256000));
      if (file) {
        const form = await req.formData(),
          f = form.get("file");
        check(f instanceof File);
        return json(
          await upload(
            store,
            actor,
            f,
            JSON.parse(String(form.get("edit") || "{}")),
          ),
        );
      }
      return json(
        await execute(
          store,
          actor,
          req.headers.get("idempotency-key") || "",
          await req.json(),
        ),
      );
    }
    let id = store?.id;
    if (!id) {
      check(mobile() && matchesHost(host) && !privateView, "missing");
      const app = await identity(
        pool,
        z.uuid().parse(req.headers.get("x-application-id") || params.app),
        z.coerce
          .number()
          .int()
          .positive()
          .parse(req.headers.get("x-native-build") || params.build),
      );
      check(app.audience === "CUSTOMER" && app.store_id, "missing");
      id = app.store_id;
    }
    if (params.media) {
      if (store && actor)
        await transaction(actor, (db) => access(db, store, actor, false));
      const video = params.size === "video",
        data = await media(
          id,
          params.media,
          privateView ? "manage" : store ? "web" : "app",
          params.size || "card",
        );
      const h = {
        ...headers,
        "Content-Type": video ? "video/mp4" : "image/webp",
        "Accept-Ranges": "bytes",
      };
      const range = req.headers.get("range");
      if (range) {
        const m = /^bytes=(\d+)-(\d*)$/.exec(range),
          start = Number(m?.[1]),
          end = Math.min(data.length - 1, Number(m?.[2] || data.length - 1));
        if (!m || start > end)
          return new Response(null, { status: 416, headers: h });
        return new Response(new Uint8Array(data.subarray(start, end + 1)), {
          status: 206,
          headers: {
            ...h,
            "Content-Range": `bytes ${start}-${end}/${data.length}`,
          },
        });
      }
      return new Response(new Uint8Array(data), { headers: h });
    }
    if (store && actor)
      return json(
        await transaction(actor, async (db) => {
          const role = await access(db, store, actor, false);
          if (params.history)
            return (
              await db.query(
                "SELECT m.*,coalesce(u.name,'Order') name FROM shop_movements m LEFT JOIN users u ON u.id=m.actor WHERE m.store_id=$1 AND variant=$2 ORDER BY created DESC LIMIT 50",
                [id, z.uuid().parse(params.history)],
              )
            ).rows;
          return {
            ...(await list(store.id, "manage", params, db)),
            owner: role === "OWNER",
          };
        }),
      );
    return json(await list(id, store ? "web" : "app", params));
  } catch (e) {
    const code = e instanceof Error ? e.message : "invalid";
    const status = (
      {
        denied: 403,
        Denied: 403,
        missing: 404,
        disabled: 404,
        conflict: 409,
        stock: 409,
        terms: 403,
        media: 422,
        incomplete: 422,
        limit: 429,
      } as Record<string, number>
    )[code];
    return Response.json(
      {
        error: { code: typeof status === "number" ? code : "invalid" },
        meta: { requestId, apiVersion: "v1" },
      },
      { status: typeof status === "number" ? status : 400, headers },
    );
  }
}
export const GET = handle,
  POST = handle;
