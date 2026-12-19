import { NextRequest, NextResponse } from "next/server";
import { fetchReclaimAlerts } from "@/lib/providers/reclaim";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const kindRaw = sp.get("kind") ?? "summary";
  const kind = ["alerts", "speeds", "hotspots", "cameras", "summary"].includes(kindRaw)
    ? (kindRaw as "alerts" | "speeds" | "hotspots" | "cameras" | "summary")
    : "summary";

  const res = await fetchReclaimAlerts({
    system: sp.get("system") ?? undefined,
    city: sp.get("city") ?? undefined,
    kind,
    limit: sp.get("limit") ? Math.min(50, Number(sp.get("limit"))) : 15,
  });

  if (!res.ok) {
    return NextResponse.json(res, { status: res.status ?? 503 });
  }
  return NextResponse.json(res);
}
