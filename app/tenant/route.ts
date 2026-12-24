import { NextResponse, type NextRequest } from "next/server";

import {
  passwordUser,
  authRateLimit,
  createSession,
  currentUser,
  digest,
} from "../../lib/auth";
import { cookies } from "next/headers";
import { query } from "../../lib/db";
import { manage, resolve } from "../../lib/commerce/stores";

const headers = {
  "Cache-Control": "private, no-store",
  "Content-Type": "text/html; charset=utf-8",
  "X-Robots-Tag": "noindex",
};
const deny = (status = 404) =>
  new NextResponse("Unavailable · ဝင်ရောက်၍ မရပါ", { status, headers });
function escape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
function page(content: string, lang = "en", accent = "#136652") {
  return new NextResponse(
    `<!doctype html><html lang="${lang}"><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>Store · ဆိုင်</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f4ef;color:#162522;font:17px/1.7 system-ui;display:grid;min-height:100svh;place-items:center;padding:20px}
main{width:min(100%,660px);background:white;border-radius:26px;overflow:hidden;box-shadow:0 12px 50px #13211b10;overflow-wrap:anywhere}
header{height:116px;background:radial-gradient(circle at 82% 120%,transparent 23%,#ffffff38 23% 29%,transparent 29% 35%,#ffffff38 35% 41%,transparent 41%),${accent}}
section{padding:clamp(22px,6vw,52px)}h1{font-size:clamp(30px,6vw,48px);line-height:1.25;letter-spacing:-.03em;margin:16px 0}
small{display:inline-block;background:#e4f6ed;color:#145539;border-radius:20px;padding:4px 14px;font-weight:bold}
a{color:#254d47}footer{margin-top:32px;padding-top:18px;border-top:1px solid #ddd}
input,button{display:block;width:100%;padding:12px;border-radius:10px;font:inherit;border:1px solid #adbdbb;margin:4px 0 16px}
button{color:white;background:#183c38;cursor:pointer}
</style><main><header></header><section>${content}</section></main></html>`,
    { headers },
  );
}
export async function GET(req: NextRequest) {
  const store = await resolve(req.headers.get("host") ?? "");
  if (!store) return deny();
  const my = store.locale === "my";
  const title = `<h1>${escape(store.display_name)}</h1><p>${escape(store.description)}</p>`;
  if (req.headers.get("x-store-view") !== "/manage")
    return page(
      `<small>● ${my ? "ဆိုင်ဖွင့်ထားသည်" : "Store open"}</small>${title}<footer><a href="/manage">${my ? "ဆိုင်စီမံရန်" : "Manage store"}</a></footer>`,
      store.locale,
      store.accent,
    );
  const user = await currentUser();
  if (!user)
    return page(
      `<h1>Merchant sign in</h1><form method="post" action="/manage"><label>Email<input type=email name=email required autocomplete=username></label><label>Password<input type=password name=password required autocomplete=current-password></label><button>Sign in · ဝင်ရန်</button></form>`,
    );
  const logout =
    '<form method="post" action="/manage"><button name="logout" value="1">Sign out · ထွက်ရန်</button></form>';
  const result = await manage(store, user.id).catch(() => null);
  if (!result)
    return new NextResponse(
      await page("<p>Access denied</p>" + logout).text(),
      { status: 403, headers },
    );
  return page(
    `<small>${result.auth.role} · ${store.status}</small>${title}<p>${escape(user.name)}</p><p>${store.locale} · ${store.currency} · ${store.timezone}</p>${logout}<a href="/">${my ? "ဆိုင်သို့" : "View store"}</a>`,
    store.locale,
    store.accent,
  );
}
export async function POST(req: NextRequest) {
  const host = req.headers.get("host") ?? "";
  const secure = process.env.COOKIE_SECURE !== "false";
  if (
    req.headers.get("x-store-view") !== "/manage" ||
    req.headers.get("origin") !== (secure ? "https://" : "http://") + host ||
    !req.headers
      .get("content-type")
      ?.startsWith("application/x-www-form-urlencoded")
  )
    return deny(403);
  const store = await resolve(host);
  if (!store) return deny();
  const form = await req.formData();
  const redirect = new NextResponse(null, {
    status: 303,
    headers: { ...headers, Location: "/manage" },
  });
  if (form.has("logout")) {
    const jar = await cookies(),
      token = jar.get("market_session")?.value;
    if (token)
      await query("DELETE FROM sessions WHERE token_hash=$1", [digest(token)]);
    jar.delete("market_session");
    return redirect;
  }
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  try {
    await authRateLimit(email);
  } catch {
    return deny(429);
  }
  const user = await passwordUser(email, String(form.get("password") ?? ""));
  if (!user || !(await manage(store, user.id).catch(() => null)))
    return deny(403);
  await createSession(user.id);
  return redirect;
}
