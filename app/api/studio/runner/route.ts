import { classify, normalize } from "@/lib/commerce/host";
import { exchange, type Transfer } from "@/lib/builds/runner";
export async function GET(req: Request) {
  const start = performance.now();
  const log: Transfer = { code: "HOST_INVALID" };
  let response;
  try {
    const host = req.headers.get("host") ?? "";
    if (
      classify(host).kind !== "MARKETPLACE" ||
      (process.env.STUDIO_HOSTED === "true" &&
        normalize(host) !== new URL(process.env.APP_URL!).hostname)
    ) {
      response = new Response(null, { status: 404 });
    } else {
      response = await exchange(req, undefined, log);
    }
  } catch {
    response = new Response(null, {
      status: ["DATABASE_FAILURE", "PERSISTENCE_FAILURE"].includes(log.code)
        ? 503
        : 403,
    });
  }
  const build = req.headers.get("x-build") ?? "";
  console.info(
    JSON.stringify({
      event: "studio.exchange",
      ...log,
      durationMs: Math.round(performance.now() - start),
      time: new Date().toISOString(),
      method: req.method,
      status: response.status,
      build: /^[0-9a-f-]{36}$/.test(build) ? build : undefined,
    }),
  );
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const PUT = GET;
