import { portal } from "@/lib/commerce/portal";
import type { NextRequest } from "next/server";
export function GET(req: NextRequest) {
  return portal(req, false);
}
export const POST = GET;
