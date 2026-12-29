import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import {
  currentUser,
  authRateLimit,
  passwordUser,
  createSession,
  rateLimit,
} from "@/lib/auth";
import { resolve } from "@/lib/commerce/stores";
import { identity, liveStore } from "@/lib/mobile/configuration";
import { authenticate } from "@/lib/mobile/sessions";
import { enabled, matchesHost } from "@/lib/mobile/origin";
import { pool } from "@/lib/db";
import { requireValue as check } from "@/lib/catalogue/model";
import { flag, response, request } from "@/lib/orders/model";
import { hash, run } from "@/lib/orders/service";
export async function POST(req: NextRequest) {
  const meta = { apiVersion: "v1", requestId: crypto.randomUUID() },
    headers = {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    };
  try {
    check(flag("CHECKOUT") || flag("ORDER_MANAGEMENT"), "disabled");
    const h = req.headers,
      host = h.get("host") || "",
      tenant = await resolve(host),
      secure = process.env.COOKIE_SECURE !== "false",
      merchant = h.get("x-order-management") === "1";
    const ip = hash(h.get("x-forwarded-for")?.split(",")[0] || "local");
    await rateLimit("orders:" + ip, 240, 60).catch(() => {
      throw Error("limit");
    });
    const cookie = secure ? "__Host-order_guest" : "order_guest";
    let store = tenant,
      user: string | undefined,
      token: string;
    if (tenant) {
      check(
        h.get("origin") === (secure ? "https://" : "http://") + host,
        "denied",
      );
      user = (await currentUser())?.id;
      token =
        req.cookies.get(cookie)?.value || randomBytes(32).toString("base64url");
    } else {
      check(
        !merchant && enabled() && matchesHost(host) && !h.has("origin"),
        "denied",
      );
      const app = await identity(
        pool,
        z.uuid().parse(h.get("x-application-id")),
        z.coerce.number().int().positive().parse(h.get("x-native-build")),
      );
      check(
        app.audience === "CUSTOMER" &&
          app.platform === "ANDROID" &&
          app.store_id,
        "denied",
      );
      store = await liveStore(pool, app.store_id);
      if (h.has("authorization"))
        user = (await authenticate(app, h.get("authorization"))).user;
      token = h.get("x-cart-token") || "";
    }
    check(store && /^[\w-]{43}$/.test(token), "denied");
    const length = Number(h.get("content-length"));
    check(length > 0 && length <= 6000000);
    const body = request.parse(await req.json());
    const c = body.command;
    if (c.action === "login") {
      check(tenant && flag("CHECKOUT") && !user);
      const email = z.email().parse(c.email).toLowerCase();
      await authRateLimit(email);
      const account = await passwordUser(
        email,
        z.string().max(128).parse(c.password),
      );
      check(account, "denied");
      await createSession(account.id);
      return NextResponse.json({ data: { ok: true }, meta }, { headers });
    }
    let file: Buffer | undefined;
    if (body.image) {
      check(
        merchant
          ? c.action === "qr" && user
          : c.action === "change" &&
              c.operation === "submitEvidence" &&
              flag("PAYMENT_EVIDENCE"),
      );
      await rateLimit("evidence:" + ip, 15, 600);
      const img = sharp(Buffer.from(body.image, "base64"), {
        limitInputPixels: 16000000,
        failOn: "warning",
      });
      const info = await img.metadata();
      check(["png", "jpeg", "webp"].includes(info.format) && !info.pages);
      file = await img
        .rotate()
        .resize(1400, 1400, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 86 })
        .toBuffer();
      check(file.length <= 1400000);
    }
    if (c.action === "submit") await rateLimit("checkout:" + ip, 30, 600);
    const data = await run(
      {
        store,
        user,
        guest: hash(token),
        merchant,
        channel: tenant ? "web" : "app",
      },
      z.uuid().parse(h.get("idempotency-key")),
      c,
      file,
    );
    const res = NextResponse.json(
      { data: response.parse(data), meta },
      { headers },
    );
    if (tenant && !user)
      res.cookies.set(cookie, token, {
        httpOnly: true,
        secure,
        sameSite: "lax",
        path: "/",
        maxAge: c.action === "forget" ? 0 : 7776000,
      });
    return res;
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    const error = [
      "denied",
      "disabled",
      "expired",
      "missing",
      "pair",
      "conflict",
      "transition",
      "method",
      "location",
      "changed",
      "unavailable",
      "limit",
      "login",
      "revoked",
      "stock",
      "SESSION_EXPIRED",
      "SESSION_REVOKED",
    ].includes(message)
      ? message
      : "invalid";
    return NextResponse.json(
      { error: { code: error }, meta },
      {
        headers,
        status:
          error === "denied"
            ? 403
            : error === "limit"
              ? 429
              : error === "missing"
                ? 404
                : 409,
      },
    );
  }
}
