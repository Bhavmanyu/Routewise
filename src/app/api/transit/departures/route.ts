import { NextRequest, NextResponse } from "next/server";
import { fetchReclaimDepartures } from "@/lib/providers/reclaim";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const stop = sp.get("stop");
  if (!stop) {
    return NextResponse.json(
      { ok: false, error: "Missing required stop parameter." },
      { status: 400 }
    );
  }

  const res = await fetchReclaimDepartures({
    system: sp.get("system") ?? undefined,
    stop,
    time: sp.get("time") ?? undefined,
    route: sp.get("route") ?? undefined,
    windowMin: sp.get("window_min") ? Number(sp.get("window_min")) : 60,
    limit: sp.get("limit") ? Math.min(60, Number(sp.get("limit"))) : 20,
  });

  if (!res.ok) {
    return NextResponse.json(res, { status: res.status ?? 503 });
  }
  return NextResponse.json(res);
}
