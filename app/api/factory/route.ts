import { currentUser, rateLimit } from "@/lib/auth";
import { create, control, redeem } from "@/lib/factory/service";
import { logo, ensure } from "@/lib/commerce/profile";
import { query } from "@/lib/db";
import sharp from "sharp";
import { z } from "zod";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
export async function GET(req: Request) {
  if (
    process.env.FACTORY_ENABLED !== "true" ||
    (await currentUser())?.role !== "ADMIN"
  )
    return new Response(null, { status: 403, headers });
  const slug = new URL(req.url).searchParams.get("slug")?.slice(0, 63) ?? "";
  const jobs = await query(
    `SELECT j.id,j.slug,j.spec->>'name' AS name,
 CASE WHEN j.state='READY' AND NOT EXISTS(
   SELECT FROM merchant_releases r JOIN mobile_applications m ON m.id=r.app
   WHERE r.origin=$2 AND r.status='CURRENT' AND m.status='ACTIVE' AND NOT m.maintenance AND m.minimum_build<=r.version
 ) THEN 'PARTIALLY_READY' ELSE j.state END state,j.failure,j.app,j.build,b.status AS progress,b.failure AS reason,b.version,s.status AS store_status,
 k.suspended,k.certificate,(SELECT jsonb_object_agg(f.kind,f.id) FROM android_artifacts f WHERE f.build=b.id AND f.deleted IS NULL AND expires>now()) files,
 (SELECT count(*) FROM factory_events x WHERE x.job=j.id AND action='CUSTOMER_DOWNLOAD') customer_downloads,
 (SELECT count(*) FROM factory_events x WHERE x.job=j.id AND action='MERCHANT_DOWNLOAD') merchant_downloads,
 EXISTS(SELECT FROM mobile_sessions t JOIN mobile_applications m ON t.application_id=m.id WHERE m.audience='MERCHANT' AND t.user_id=j.owner_id AND t.revoked_at IS NULL AND t.expires_at>now()) authenticated,
 EXISTS(SELECT FROM shop_products WHERE store_id=j.store AND status='published') product,
 EXISTS(SELECT FROM shop_orders WHERE store_id=j.store) orders
 FROM factory_jobs j LEFT JOIN stores s ON s.id=j.store LEFT JOIN factory_signers k ON k.app=j.app LEFT JOIN android_builds b ON b.id=j.build
 WHERE j.slug LIKE $1 ORDER BY j.created DESC LIMIT 50`,
    [slug.replace(/[^a-z0-9]/g, "") + "%", process.env.APP_URL],
  );
  const [stats] = await query(`SELECT (SELECT count(*) FROM stores) merchants,
 count(*) filter(where state='INVITED') pending,count(*) filter(where state='READY') ready,count(*) filter(where state='FAILED') failed,
 count(*) filter(where state in ('APPLICATION','SIGNING','REQUEST','BUILDING')) processing,
 round(avg(extract(epoch from ready-created))) seconds,
 (SELECT count(*) FROM android_builds WHERE status='QUEUED') queued,
 (SELECT round(avg(extract(epoch from updated-created))) FROM android_builds WHERE status='SUCCEEDED') build_seconds,
 (SELECT count(*) FROM android_builds WHERE status in ('RUNNING','VERIFYING','UPLOADING')) running,
 (SELECT count(*) FROM factory_signers WHERE NOT suspended AND expires>now()) signed,
 (SELECT count(*) FROM factory_events WHERE action='CUSTOMER_DOWNLOAD') customer,
 (SELECT count(*) FROM factory_events WHERE action='MERCHANT_DOWNLOAD') merchant,
 (SELECT count(*) FROM factory_signers WHERE suspended) blocked FROM factory_jobs`);
  const versions = await query(
    "select version,status,minimum from merchant_releases where origin=$1 order by version desc limit 10",
    [process.env.APP_URL],
  );
  const distribution = await query(`SELECT version,count(*) total FROM (
    SELECT DISTINCT ON (app) app, version FROM android_builds WHERE status='SUCCEEDED' ORDER BY app,version DESC
  ) latest GROUP BY version ORDER BY version DESC`);
  const failures = await query(
    `SELECT failure,count(*) total FROM android_builds WHERE status='FAILED' AND failure IS NOT NULL GROUP BY failure ORDER BY total DESC`,
  );
  return Response.json(
    { jobs, stats, versions, distribution, failures },
    { headers },
  );
}
async function image(file: FormDataEntryValue | null) {
  if (file === null || file === "") return;
  ensure(typeof file !== "string");
  if (!file.name && !file.size) return;
  const data = await logo(file);
  const meta = await sharp(data).metadata();
  ensure(Math.min(meta.width, meta.height) >= 96);
  return data;
}
export async function POST(req: Request) {
  try {
    ensure(
      process.env.FACTORY_ENABLED === "true" &&
        process.env.APP_URL &&
        req.headers.get("origin") === process.env.APP_URL,
    );
    if (req.headers.get("content-type") === "application/json") {
      const { token } = z
        .strictObject({ token: z.string().length(43) })
        .parse(await req.json());
      await rateLimit(
        "factory-ip:" +
          (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local"),
        60,
        600,
      );
      const file = await redeem(token, (await currentUser())?.id);
      return new Response(new Uint8Array(file.bytes), {
        headers: {
          ...headers,
          "Content-Type": "application/vnd.android.package-archive",
          "Content-Disposition": 'attachment; filename="' + file.kind + '.apk"',
        },
      });
    }
    const actor = await currentUser();
    ensure(actor?.role === "ADMIN");
    await rateLimit("factory:" + actor.id, 90, 600);
    const size = Number(req.headers.get("content-length"));
    ensure(size > 0 && size <= 8500000);
    const f = await req.formData(),
      action = String(f.get("action")),
      id = String(f.get("id"));
    const result =
      action === "create"
        ? await create(
            actor.id,
            id,
            JSON.parse(String(f.get("spec"))),
            await image(f.get("logo")),
            await image(f.get("splash")),
          )
        : await control(actor.id, id, action);
    return Response.json(result, { headers });
  } catch {
    return new Response(null, { status: 400, headers });
  }
}
