import { exchange } from "@/lib/builds/runner";
export async function GET(req: Request) {
  let response;
  try {
    response = await exchange(req);
  } catch {
    response = new Response(null, { status: 403 });
  }
  const build = req.headers.get("x-build") ?? "";
  console.info(
    JSON.stringify({
      event: "studio.exchange",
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
