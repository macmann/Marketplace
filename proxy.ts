import { NextResponse, type NextRequest } from "next/server";
import { classify } from "./lib/commerce/host";
export function proxy(request: NextRequest) {
  const host = classify(request.headers.get("host") ?? "");
  const path = request.nextUrl.pathname;
  // v1 validates the configured API origin itself, including on reserved hosts.
  if (path === "/api/v1" || path.startsWith("/api/v1/"))
    return NextResponse.next();
  if (
    host.kind === "STOREFRONT" &&
    ([
      "/merchant.js",
      "/.well-known/assetlinks.json",
      "/business.js",
      "/business.css",
      "/manage/business",
      "/manage/sales",
      "/manage/new-order",
      "/manage/customers",
      "/manage/cash",
      "/manage/expenses",
      "/manage/reports",
      "/manage/staff",
      "/manage/receipt",
      "/brand/favicon",
      "/brand/logo",
      "/catalogue.css",
      "/catalogue.js",
      "/imports.js",
      "/cart",
      "/orders.js",
      "/manage/imports",
      "/manage/insights",
      "/products",
    ].includes(path) ||
      path.startsWith("/products/") ||
      /^\/manage\/(orders(\/[a-f0-9-]{36})?|products(\/(new|[a-f0-9-]{36}))?|inventory|collections)$/.test(
        path,
      )) &&
    request.method === "GET"
  )
    return NextResponse.next();
  // Next image optimizer creates a hostless internal request for the public logo.
  if (!request.headers.has("host") && path === "/zaysine-logo.webp")
    return NextResponse.next();
  if (host.kind === "MARKETPLACE" && path !== "/tenant") {
    if (!request.headers.has("x-store-view")) return NextResponse.next();
    const headers = new Headers(request.headers);
    headers.delete("x-store-view");
    return NextResponse.next({ request: { headers } });
  }
  if (
    host.kind === "STOREFRONT" &&
    (path === "/" || path === "/manage") &&
    !request.headers.has("next-action")
  ) {
    const headers = new Headers(request.headers);
    headers.set("x-store-view", path);
    return NextResponse.next({ request: { headers } });
  }
  return new NextResponse("Not found", {
    status: 404,
    headers: { "Cache-Control": "private, no-store" },
  });
}

// Next clones proxy bodies up to 10 MiB. Only this route owns its host gate
// and bounded stream. Keep descendants and similarly named routes covered.
export const config = { matcher: ["/((?!api/studio/runner$).*)"] };
