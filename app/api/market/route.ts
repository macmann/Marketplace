import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import sharp from "sharp";
import { eligible } from "@/lib/market/search";
import { media } from "@/lib/catalogue/media";
import { classify } from "@/lib/commerce/host";
import { currentUser, rateLimit } from "@/lib/auth";
import { requireValue as check } from "@/lib/catalogue/model";
import { flag } from "@/lib/orders/model";
import { hash } from "@/lib/orders/service";
import { execute, cleanError, owner } from "@/lib/market/checkout";
import { cookie, secure } from "@/lib/market/session";
import { query } from "@/lib/db";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
function gate(req: NextRequest) {
  const host = req.headers.get("host") || "";
  check(
    flag("MARKETPLACE") && classify(host).kind === "MARKETPLACE",
    "disabled",
  );
  return host;
}
export async function GET(req: NextRequest) {
  try {
    gate(req);
    const { store, asset, size } = Object.fromEntries(req.nextUrl.searchParams);
    if (size === "logo") {
      const [shop] = await query(
        "select logo from stores st where st.id=$1 and logo is not null and exists(select from shop_products p where p.store_id=st.id and " +
          eligible +
          ")",
        [z.uuid().parse(store)],
      );
      check(shop, "missing");
      const thumb = await sharp(shop.logo)
        .resize(144, 144, { fit: "inside", withoutEnlargement: true })
        .webp()
        .toBuffer();
      return new Response(new Uint8Array(thumb), {
        headers: { ...headers, "Content-Type": "image/webp" },
      });
    }
    const data = await media(z.uuid().parse(store), asset, "market", size);
    return new Response(new Uint8Array(data), {
      headers: {
        ...headers,
        "Content-Type": size === "video" ? "video/mp4" : "image/webp",
      },
    });
  } catch {
    return new Response(null, { status: 404, headers });
  }
}
export async function POST(req: NextRequest) {
  try {
    const host = gate(req);
    check(
      req.headers.get("origin") === (secure ? "https://" : "http://") + host,
      "denied",
    );
    const length = Number(req.headers.get("content-length"));
    check(length > 0 && length <= 6000000);
    const ip = hash(
      req.headers.get("x-forwarded-for")?.split(",")[0] || "local",
    );
    await rateLimit("market:" + ip, 240, 60);
    const token =
      req.cookies.get(cookie)?.value || randomBytes(32).toString("base64url");
    check(/^[\w-]{43}$/.test(token));
    const guest = hash(token),
      user = (await currentUser())?.id;
    const { key, image, ...body } = await req.json();
    if (user)
      await query(
        `with moved as(delete from market_marks where principal=$1 and kind<>'recent' returning kind,target,touched) insert into market_marks select $2,kind,target,touched from moved on conflict do nothing`,
        [owner({ guest }), owner({ guest, user })],
      );
    let file: Buffer | undefined;
    if (image) {
      check(
        body.action === "change" &&
          body.operation === "submitEvidence" &&
          flag("PAYMENT_EVIDENCE"),
      );
      await rateLimit("market-proof:" + ip, 15, 600);
      const img = sharp(Buffer.from(z.string().parse(image), "base64"), {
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
    if (["submit", "resume"].includes(body.action))
      await rateLimit("market-submit:" + ip, 30, 600);
    const data = await execute({ guest, user }, body, key, file);
    const response = NextResponse.json({ data }, { headers });
    response.cookies.set(cookie, token, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: 90 * 86400,
    });
    return response;
  } catch (e) {
    const error = cleanError(e);
    return NextResponse.json(
      { error },
      {
        headers,
        status: error === "denied" ? 403 : error === "missing" ? 404 : 409,
      },
    );
  }
}
