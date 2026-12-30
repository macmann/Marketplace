import { dashboard } from "@/lib/market/dashboard";
import type { NextRequest } from "next/server";
export function GET(req: NextRequest) {
  return dashboard(req, false);
}
