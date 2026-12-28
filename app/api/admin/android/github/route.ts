import { receive } from "@/lib/builds/webhook";
export async function POST(request: Request) {
  if (
    request.headers.get("x-github-event") !== "workflow_run" ||
    !process.env.BUILD_WEBHOOK_SECRET
  )
    return new Response(null, { status: 403 });
  try {
    const body = Buffer.from(await request.arrayBuffer());
    if (body.length > 1000000) return new Response(null, { status: 413 });
    await receive(body, request.headers.get("x-hub-signature-256") ?? "");
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 403 });
  }
}
