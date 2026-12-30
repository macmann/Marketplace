import { cataloguePage } from "@/lib/catalogue/page";
import { enabled } from "@/lib/business/model";
import { currentUser } from "@/lib/auth";
import { resolve, manage } from "@/lib/commerce/stores";
import { headers, escape } from "@/lib/commerce/view";
import type { NextRequest } from "next/server";
export async function GET(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (
    !/^\/manage\/(business|sales|new-order|customers|cash|expenses|reports|staff|receipt)$/.test(
      path,
    )
  )
    return cataloguePage(req);
  const store = await resolve(req.headers.get("host") || ""),
    user = await currentUser();
  if (!enabled() || !store)
    return new Response("Unavailable", { status: 404, headers });
  if (!user || !(await manage(store, user.id).catch(() => null)))
    return new Response('<a href="/manage">Sign in · ဝင်ရန်</a>', {
      status: 403,
      headers: { ...headers, "Content-Type": "text/html;charset=utf-8" },
    });
  return new Response(
    `<!doctype html><html lang="${store.locale}"><meta charset=utf-8><title>${escape(store.display_name)} · ZaySine</title><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/business.css"><body><header></header><aside id="network" role="status"></aside><main aria-busy="true">ZaySine …</main><dialog></dialog><div id="toast" role="alert"></div><script src="/business.js" defer></script></body></html>`,
    {
      headers: {
        ...headers,
        "Content-Type": "text/html;charset=utf-8",
        "Content-Security-Policy":
          "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
      },
    },
  );
}
