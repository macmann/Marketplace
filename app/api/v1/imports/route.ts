import type { NextRequest } from "next/server";
import { currentUser, rateLimit } from "@/lib/auth";
import { resolve } from "@/lib/commerce/stores";
import { gate } from "@/lib/imports/schema";
import { asset, command, history } from "@/lib/imports/jobs";
import { requireValue as check } from "@/lib/catalogue/model";
import { z } from "zod";
async function handle(req: NextRequest) {
  const headers = { "Cache-Control": "private, no-store" },
    meta = { requestId: crypto.randomUUID(), apiVersion: "v1" };
  try {
    check(gate(), "missing");
    const host = req.headers.get("host") || "",
      store = await resolve(host),
      user = await currentUser();
    check(store && user, "denied");
    const write = req.method === "POST";
    await rateLimit("imports:" + user.id + write, write ? 60 : 180, 60).catch(
      () => {
        throw Error("limit");
      },
    );
    let data;
    if (!write) {
      const id = req.nextUrl.searchParams.get("id");
      data = await history(store, user.id, id ? z.uuid().parse(id) : undefined);
    } else {
      check(
        req.headers.get("origin") ===
          (process.env.COOKIE_SECURE === "false" ? "http://" : "https://") +
            host,
        "denied",
      );
      const file = req.headers
          .get("content-type")
          ?.startsWith("multipart/form-data"),
        length = Number(req.headers.get("content-length"));
      check(length > 0 && length <= (file ? 24 * 1048576 + 65536 : 64000));
      if (file) {
        const f = (await req.formData()).get("file");
        check(f instanceof File);
        data = await asset(store, user.id, f);
      } else data = await command(store, user.id, await req.json());
    }
    return Response.json({ data, meta }, { headers });
  } catch (e) {
    const code = e instanceof Error ? e.message : "";
    const status = new Map([
      ["Denied", 403],
      ["denied", 403],
      ["limit", 429],
      ["conflict", 409],
      ["missing", 404],
      ["media", 422],
    ]).get(code);
    return Response.json(
      { error: { code: status ? code : "invalid" }, meta },
      { status: status || 400, headers },
    );
  }
}
export const GET = handle,
  POST = handle;
