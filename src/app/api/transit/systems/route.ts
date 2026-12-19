import { NextRequest, NextResponse } from "next/server";
import { fetchReclaimSystems } from "@/lib/providers/reclaim";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("query") ?? undefined;
  const latRaw = searchParams.get("lat");
  const lonRaw = searchParams.get("lon");

  const lat = latRaw !== null ? Number(latRaw) : undefined;
  const lon = lonRaw !== null ? Number(lonRaw) : undefined;

  if ((lat !== undefined && !Number.isFinite(lat)) || (lon !== undefined && !Number.isFinite(lon))) {
    return NextResponse.json(
      { ok: false, error: "Invalid lat/lon coordinates" },
      { status: 400 }
    );
  }

  const result = await fetchReclaimSystems({ query, lat, lon });
  if (!result.ok) {
    return NextResponse.json(result, { status: result.status ?? 503 });
  }
  return NextResponse.json(result, {
    headers: {
      "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1200",
    },
  });
}
