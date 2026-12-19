import { NextRequest, NextResponse } from "next/server";
import { fetchReclaimRoute } from "@/lib/providers/reclaim";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const route = sp.get("route");
  if (!route) {
    return NextResponse.json(
      { ok: false, error: "Missing required route parameter." },
      { status: 400 }
    );
  }

  const res = await fetchReclaimRoute({
    system: sp.get("system") ?? undefined,
    route,
    stop: sp.get("stop") ?? undefined,
    limitStops: sp.get("limit_stops") ? Math.min(300, Number(sp.get("limit_stops"))) : 120,
  });

  if (!res.ok) {
    return NextResponse.json(res, { status: res.status ?? 503 });
  }
  return NextResponse.json(res);
}
