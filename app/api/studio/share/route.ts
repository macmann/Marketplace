import { shared } from "@/lib/studio/service";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};
export async function POST(request: Request) {
  try {
    if (request.headers.get("content-type") !== "application/json")
      throw Error();
    return Response.json(await shared((await request.json()).token), {
      headers,
    });
  } catch {
    return new Response(null, { status: 404, headers });
  }
}
