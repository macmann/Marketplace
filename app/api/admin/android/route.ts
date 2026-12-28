import { currentUser } from "@/lib/auth";
import { operateBuild } from "@/lib/builds/service";
import { download } from "@/lib/builds/storage";
import { z } from "zod";
const headers = { "Cache-Control": "private, no-store" };
export async function POST(request: Request) {
  const actor = await currentUser();
  if (
    !actor ||
    actor.role !== "ADMIN" ||
    !process.env.APP_URL ||
    request.headers.get("origin") !== new URL(process.env.APP_URL).origin ||
    request.headers.get("content-type") !== "application/json"
  )
    return new Response(null, { status: 403, headers });
  try {
    const input = await request.json();
    if (input.action === "download") {
      const { id } = z
        .strictObject({ action: z.literal("download"), id: z.uuid() })
        .parse(input);
      const result = await download(actor.id, id);
      return new Response(new Uint8Array(result.bytes), {
        headers: {
          ...headers,
          "Content-Disposition":
            'attachment; filename="' + result.filename + '"',
          "Content-Type":
            result.kind === "APK"
              ? "application/vnd.android.package-archive"
              : "application/octet-stream",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    return Response.json(await operateBuild(actor.id, input), { headers });
  } catch {
    return Response.json(
      { error: "Invalid or unavailable build operation" },
      { status: 400, headers },
    );
  }
}
