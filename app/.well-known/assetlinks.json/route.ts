import { normalize, config } from "@/lib/commerce/host";
import { resolve } from "@/lib/commerce/stores";
import { registered } from "@/lib/builds/environment";
import { query } from "@/lib/db";
export async function GET(req: Request) {
  const hostname = normalize(req.headers.get("host") ?? "");
  const { root, enabled } = config();
  const staging = process.env.DEPLOYMENT_ENV === "staging";
  const off = () =>
    Response.json([], {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  if (
    !enabled ||
    root !== (staging ? "staging.zaysine.online" : "zaysine.online") ||
    !hostname ||
    process.env.MERCHANT_APP_ENABLED !== "true" ||
    process.env.MERCHANT_APP_LINKS !== "true" ||
    (hostname !== root && !(await resolve(hostname)))
  )
    return off();
  const canonical = "online.zaysine.merchant";
  const pkg = staging ? canonical + ".staging" : canonical;
  const [app] = await query(
    "SELECT id FROM mobile_applications WHERE audience='MERCHANT' AND identifier=$1 AND platform='ANDROID' AND channel='PRODUCTION' AND status='ACTIVE' AND NOT maintenance",
    [canonical],
  );
  if (!app) return off();
  const fingerprints = [];
  for (const purpose of [
    "DIRECT_DISTRIBUTION_RELEASE",
    "PLAY_APP_SIGNING_REFERENCE",
  ] as const) {
    if (staging && purpose !== "DIRECT_DISTRIBUTION_RELEASE") continue;
    try {
      const { certificate } = registered(app.id, pkg, purpose);
      fingerprints.push(certificate.toUpperCase().match(/../g)!.join(":"));
    } catch {
      continue;
    }
  }
  if (!fingerprints.length) return off();
  return Response.json(
    [
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: pkg,
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ],
    { headers: { "Cache-Control": "no-store" } },
  );
}
