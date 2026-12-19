import { NextRequest, NextResponse } from "next/server";
import { fetchReclaimStops } from "@/lib/providers/reclaim";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const system = sp.get("system") ?? undefined;
  const q = sp.get("q") ?? undefined;
  const latRaw = sp.get("lat");
  const lonRaw = sp.get("lon");
  const limitRaw = sp.get("limit");

  const lat = latRaw !== null ? Number(latRaw) : undefined;
  const lon = lonRaw !== null ? Number(lonRaw) : undefined;
  const limit = limitRaw !== null ? Math.min(25, Math.max(1, Number(limitRaw))) : 8;

  if (!q && (lat === undefined || lon === undefined)) {
    return NextResponse.json(
      { ok: false, error: "Provide q or lat/lon." },
      { status: 400 }
    );
  }

  const res = await fetchReclaimStops({
    system,
    q,
    lat: Number.isFinite(lat) ? lat : undefined,
    lon: Number.isFinite(lon) ? lon : undefined,
    limit,
  });

  if (!res.ok) {
    return NextResponse.json(res, { status: res.status ?? 503 });
  }
  return NextResponse.json(res);
}
