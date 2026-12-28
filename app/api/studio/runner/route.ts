import { exchange } from "@/lib/builds/runner";
export async function GET(req: Request) {
  try {
    return await exchange(req);
  } catch {
    return new Response(null, { status: 403 });
  }
}
export const PUT = GET;
