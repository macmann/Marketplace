import { resolve } from "@/lib/commerce/stores";
import { query } from "@/lib/db";
import { monogram } from "@/lib/builds/manifest";
import sharp from "sharp";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ role: string }> },
) {
  const { role } = await params;
  const missing = () =>
    new Response(null, {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  const store = await resolve(req.headers.get("host") ?? "");
  if (!store || !["favicon", "logo"].includes(role)) return missing();
  const [s] = await query(
    `SELECT s.logo,s.display_name,s.brand_revision,i.data FROM stores s
 LEFT JOIN studio_projects p ON p.store=s.id AND p.brand=s.brand_revision
 LEFT JOIN studio_assets i ON i.project=p.id AND i.id::text=p.published->>'favicon'
 WHERE s.id=$1 AND s.status='ACTIVE'`,
    [store.id],
  );
  if (!s || String(s.brand_revision) !== new URL(req.url).searchParams.get("v"))
    return missing();
  const favicon = role === "favicon";
  const bytes =
    (favicon && s.data) || s.logo || (await monogram(s.display_name));
  const image = favicon
    ? await sharp(bytes)
        .resize(64, 64, {
          fit: "contain",
          background: s.logo || s.data ? "#00000000" : "#136652",
        })
        .png()
        .toBuffer()
    : bytes;
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": favicon ? "image/png" : "image/webp",
      "Cache-Control": "private, no-cache",
      Vary: "Host",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
