import { flag } from "../orders/model";
import { gate } from "../imports/schema";
import { escape as h, headers } from "../commerce/view";
import { type Store, resolve, transaction } from "../commerce/stores";
import { enabled } from "./model";
import { access } from "./service";
import { list } from "./read";
import { currentUser } from "../auth";
import type { NextRequest } from "next/server";
export function panel(s: Store, view: string, lang: string, user = "") {
  return `<link rel="stylesheet" href="/catalogue.css"><div id="catalogue" data-business="${flag("POS_LITE")}" data-market="${flag("MARKETPLACE")}" data-orders="${flag(view.startsWith("/manage") ? "ORDER_MANAGEMENT" : "CHECKOUT")}" data-imports="${gate()}" data-scope="${s.id}:${user}" data-shop="${h(s.display_name)}" data-view="${h(view)}" lang="${lang}" style="--brand:${s.accent}"></div><script src="${view === "/cart" || view.startsWith("/manage/orders") ? "/orders.js" : view === "/manage/imports" ? "/imports.js" : "/catalogue.js"}" defer></script>`;
}
export async function cataloguePage(req: NextRequest) {
  const deny = () => new Response("Unavailable", { status: 404, headers });
  if (!enabled()) return deny();
  const store = await resolve(req.headers.get("host") || "");
  if (!store) return deny();
  const path = req.nextUrl.pathname,
    privateView = path.startsWith("/manage/");
  if (path === "/manage/imports" && !gate()) return deny();
  let title = store.display_name,
    meta = "",
    actor = "";
  if (
    (path === "/cart" && !flag("CHECKOUT")) ||
    (path.startsWith("/manage/orders") && !flag("ORDER_MANAGEMENT"))
  )
    return deny();
  if (privateView && !path.startsWith("/manage/orders")) {
    const u = await currentUser();
    if (
      !u ||
      !(await transaction(u.id, async (db) => {
        await access(db, store, u.id, false);
        return true;
      }).catch(() => false))
    )
      return deny();
    actor = u.id;
  } else if (path.startsWith("/products/")) {
    const item = (
      await list(store.id, "web", {
        slug: decodeURIComponent(path.slice(10)),
      }).catch(() => null)
    )?.products[0];
    if (!item || !("description" in item)) return deny();
    title = item.name + " · " + title;
    const base =
      (process.env.COOKIE_SECURE === "false" ? "http://" : "https://") +
      req.headers.get("host");
    meta = `<meta property="og:title" content="${h(title)}"><meta property="og:description" content="${h(item.description.slice(0, 200))}"><meta property="og:image" content="${h(base)}/api/v1/catalogue?media=${item.media[0].id}&amp;size=detail">`;
  }
  return new Response(
    `<!doctype html><html lang="${store.locale}"><meta charset=utf-8><title>${h(title)}</title>${meta}<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:#f5f7f6">${panel(store, path, store.locale, actor)}</body></html>`,
    { headers: { ...headers, "Content-Type": "text/html;charset=utf-8" } },
  );
}
