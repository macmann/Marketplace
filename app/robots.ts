import type { MetadataRoute } from "next";
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/api/market?store="],
      disallow: [
        "/manage",
        "/shop/cart",
        "/shop/orders",
        "/shop/saved",
        "/account",
        "/admin",
        "/api",
        "/verify",
        "/sell",
      ],
    },
    sitemap: (process.env.APP_URL || "http://localhost:3000") + "/sitemap.xml",
  };
}
