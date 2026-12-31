import { requireAdmin } from "@/lib/auth";
import { release } from "@/lib/readiness";
import { z } from "zod";
export async function GET(req: Request) {
  await requireAdmin();
  const id = z.uuid().safeParse(new URL(req.url).searchParams.get("app"));
  const report = id.success && (await release(id.data));
  if (!report) return new Response(null, { status: 404 });
  return Response.json(report, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": 'attachment; filename="android-review.json"',
    },
  });
}
