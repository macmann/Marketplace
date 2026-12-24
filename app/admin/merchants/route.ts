import { portal } from "@/lib/commerce/portal";
import type { NextRequest } from "next/server";
export function GET(req: NextRequest) {
  return portal(req, true);
}
export const POST = GET;
