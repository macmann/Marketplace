import { receive } from "@/lib/imports/telegram";
import { gate } from "@/lib/imports/schema";
import { rateLimit } from "@/lib/auth";
export async function POST(req: Request) {
  if (
    !gate() ||
    process.env.TELEGRAM_INGEST_ENABLED !== "true" ||
    req.headers.get("host") !== new URL(process.env.APP_URL!).host
  )
    return new Response(null, { status: 404 });
  const size = Number(req.headers.get("content-length"));
  if (!size || size > 128000) return new Response(null, { status: 413 });
  try {
    const body = await req.json();
    await rateLimit(
      "import-hook:" + String(body.message?.chat?.id).slice(0, 20),
      90,
      60,
    );
    await receive(
      body,
      req.headers.get("X-Telegram-Bot-Api-Secret-Token") || "",
    );
    return new Response(null, { status: 200 });
  } catch {
    return new Response(null, { status: 403 });
  }
}
