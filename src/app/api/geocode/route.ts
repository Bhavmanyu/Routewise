import { NextRequest, NextResponse } from "next/server";
import { googleReverseGeocode } from "@/lib/providers/google-places";
import { reverseGeocodeOpenStreetMap } from "@/lib/providers/nominatim";
import { checkIpRateLimit } from "@/lib/utils/quota-guard";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rl = checkIpRateLimit(ip);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: `Too many requests. Retry in ${rl.retryAfterS}s.` },
      { status: 429 }
    );
  }

  const lat = Number(req.nextUrl.searchParams.get("lat"));
  const lon = Number(req.nextUrl.searchParams.get("lon"));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return NextResponse.json({ ok: false, error: "Invalid lat/lon" }, { status: 400 });
  }

  const res = await googleReverseGeocode({ lat, lon });
  if (res.ok) return NextResponse.json(res);

  try {
    const fallback = await reverseGeocodeOpenStreetMap({ lat, lon });
    return NextResponse.json({
      ok: true,
      fallback: true,
      source: "openstreetmap",
      ...fallback,
    });
  } catch (err) {
    return NextResponse.json({
      ok: true,
      fallback: true,
      address: `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
      city: null,
      note:
        err instanceof Error
          ? err.message
          : res.error || "Reverse geocoding is unavailable.",
    });
  }
}
