import { NextRequest, NextResponse } from "next/server";
import { googlePlacesAutocomplete } from "@/lib/providers/google-places";
import { searchOpenStreetMapPlaces } from "@/lib/providers/nominatim";
import { fetchReclaimStops } from "@/lib/providers/reclaim";
import { checkIpRateLimit } from "@/lib/utils/quota-guard";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rl = checkIpRateLimit(ip);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, suggestions: [], error: `Too many requests. Retry in ${rl.retryAfterS}s.` },
      { status: 429 }
    );
  }

  const sp = req.nextUrl.searchParams;
  const input = sp.get("q")?.trim() ?? "";
  if (input.length < 2) {
    return NextResponse.json({ ok: true, suggestions: [] });
  }

  const lat = sp.get("lat") ? Number(sp.get("lat")) : undefined;
  const lon = sp.get("lon") ? Number(sp.get("lon")) : undefined;
  const system = sp.get("system") ?? undefined;
  const sessionToken = sp.get("sessionToken") ?? undefined;

  // Try Google Places API (New) first for universal real-world search
  if (input.length >= 3) {
    const gRes = await googlePlacesAutocomplete({
      input,
      sessionToken,
      biasLat: Number.isFinite(lat) ? lat : undefined,
      biasLon: Number.isFinite(lon) ? lon : undefined,
    });
    if (gRes.ok && gRes.suggestions.length > 0) {
      return NextResponse.json({
        ok: true,
        source: "google",
        cached: Boolean(gRes.cached),
        suggestions: gRes.suggestions,
      });
    }
  }

  // Automatic zero-cost fallback: Reclaim City stop search
  if (system) {
    const rRes = await fetchReclaimStops({ system, q: input, limit: 6 });
    const places =
      ((rRes.data as { places?: Array<{ name: string; lat: number; lon: number; kind?: string }> } | null)
        ?.places) ?? [];
    if (places.length > 0) {
      return NextResponse.json({
        ok: true,
        source: "reclaim",
        suggestions: places.map((p) => ({
          id: `reclaim:${p.name}:${p.lat},${p.lon}`,
          name: p.name,
          secondaryText: p.kind === "stop" ? "Bus stop" : "Landmark",
          fullText: p.name,
          source: "reclaim",
          lat: p.lat,
          lon: p.lon,
        })),
      });
    }
  }

  try {
    const result = await searchOpenStreetMapPlaces({
      query: input,
      biasLat: Number.isFinite(lat) ? lat : undefined,
      biasLon: Number.isFinite(lon) ? lon : undefined,
    });
    return NextResponse.json({
      ok: true,
      source: "openstreetmap",
      cached: result.cached,
      suggestions: result.suggestions,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        source: "none",
        suggestions: [],
        error:
          err instanceof Error
            ? err.message
            : "Location search is temporarily unavailable.",
      },
      { status: 502 }
    );
  }
}
