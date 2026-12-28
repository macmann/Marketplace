import { currentUser, rateLimit } from "@/lib/auth";
import { studio, StudioError } from "@/lib/studio/service";
const headers = { "Cache-Control": "private, no-store" };
export async function POST(request: Request) {
  const actor = await currentUser();
  if (
    !actor ||
    actor.role !== "ADMIN" ||
    !process.env.APP_URL ||
    request.headers.get("origin") !== new URL(process.env.APP_URL).origin
  )
    return new Response(null, { status: 403, headers });
  try {
    const type = request.headers.get("content-type") ?? "";
    if (Number(request.headers.get("content-length")) > 5300000)
      throw new StudioError("image");
    let input, file;
    if (type.startsWith("multipart/form-data")) {
      await rateLimit("studio-upload:" + actor.id, 40, 3600).catch(() => {
        throw new StudioError("limit");
      });
      const form = await request.formData();
      input = JSON.parse(String(form.get("command")));
      file = form.get("file");
      if (!(file instanceof File) || input.action !== "upload")
        throw new StudioError("image");
    } else if (type === "application/json") input = await request.json();
    else throw Error();
    const result = await studio(actor.id, input, file);
    if (Buffer.isBuffer(result))
      return new Response(new Uint8Array(result), {
        headers: {
          ...headers,
          "Content-Type": "image/webp",
          "X-Content-Type-Options": "nosniff",
        },
      });
    return Response.json(result, { headers });
  } catch (e) {
    const code =
      e instanceof StudioError
        ? e.message
        : e instanceof Error && e.message === "Usage limit"
          ? "limit"
          : "invalid";
    return Response.json(
      { error: code },
      { status: code === "conflict" ? 409 : 400, headers },
    );
  }
}
