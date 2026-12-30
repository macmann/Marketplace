import { type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { resolve } from "@/lib/commerce/stores";
import { headers } from "@/lib/commerce/view";
import { media } from "@/lib/catalogue/media";
import { query } from "@/lib/db";
import { business } from "@/lib/business/service";
import { csvCell } from "@/lib/market/dashboard";
import { requireValue as check } from "@/lib/catalogue/model";
async function handle(req: NextRequest) {
  const requestId = randomUUID(),
    meta = { requestId, apiVersion: "v1" };
  try {
    const host = req.headers.get("host") || "",
      store = await resolve(host),
      user = await currentUser();
    check(
      store &&
        user &&
        !req.headers.has("authorization") &&
        !req.headers.has("x-application-id") &&
        !req.headers.has("x-cart-token"),
      "denied",
    );
    if (req.method === "GET") {
      const ctx = await business(store, user.id, requestId, {
        action: "context",
      });
      const id = z.uuid().parse(req.nextUrl.searchParams.get("asset"));
      check(
        "capabilities" in ctx &&
          ctx.capabilities.includes("search") &&
          (
            await query(
              "select 1 from shop_products where store_id=$1 and approved and status='published' and media @> array[$2::uuid]",
              [store.id, id],
            )
          ).length,
        "denied",
      );
      return new Response(
        new Uint8Array(await media(store.id, id, "manage", "card")),
        { headers: { ...headers, "Content-Type": "image/webp" } },
      );
    }
    check(
      req.headers.get("origin") ===
        (process.env.COOKIE_SECURE === "false" ? "http://" : "https://") +
          host &&
        req.headers.get("content-type")?.split(";")[0] === "application/json",
      "denied",
    );
    const size = Number(req.headers.get("content-length"));
    check(size > 0 && size <= 600000, "limit");
    const input = await req.json();
    const data = await business(
      store,
      user.id,
      req.headers.get("idempotency-key") || "",
      input,
    );
    if (input.action === "report" && input.export) {
      const csv: string[] = [];
      for (const [section, value] of Object.entries(data)) {
        if (!value || typeof value !== "object") continue;
        const records = Array.isArray(value) ? value : [value];
        if (!records.length) continue;
        csv.push([section, ...Object.keys(records[0])].map(csvCell).join(","));
        for (const r of records)
          csv.push(["", ...Object.values(r)].map(csvCell).join(","));
      }
      return new Response(csv.join("\r\n"), {
        headers: {
          ...headers,
          "Content-Type": "text/csv;charset=utf-8",
          "Content-Disposition": "attachment; filename=business.csv",
        },
      });
    }
    return Response.json({ data, meta }, { headers });
  } catch (e) {
    const code = e instanceof Error ? e.message.toLowerCase() : "";
    const status =
      code === "denied"
        ? 403
        : ["missing", "disabled"].includes(code)
          ? 404
          : ["stock", "conflict", "changed"].includes(code)
            ? 409
            : 400;
    const safe = [
      "denied",
      "disabled",
      "missing",
      "invalid",
      "stock",
      "changed",
      "conflict",
      "limit",
      "reason",
      "amount",
      "payment",
      "phone",
      "confirm",
      "discount",
      "dates",
      "duplicate",
      "tender",
      "address",
      "transition",
    ];
    const invalid = e instanceof z.ZodError || e instanceof SyntaxError;
    return Response.json(
      {
        error: {
          code: safe.includes(code)
            ? code
            : invalid
              ? "invalid"
              : "unavailable",
        },
        meta,
      },
      { status: invalid || safe.includes(code) ? status : 503, headers },
    );
  }
}
export const GET = handle,
  POST = handle;
