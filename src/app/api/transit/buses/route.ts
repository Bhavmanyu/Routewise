import { NextRequest, NextResponse } from "next/server";
import { fetchReclaimBuses } from "@/lib/providers/reclaim";
import type { LiveBusVehicle } from "@/lib/types/mobility";

export const dynamic = "force-dynamic";

const STALE_FIX_SECONDS = 600; // 10 min vehicle fix threshold
const STALE_FEED_SECONDS = 300; // 5 min feed age threshold

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const system = sp.get("system") ?? undefined;
  const route = sp.get("route") ?? undefined;
  const bus = sp.get("bus") ?? undefined;
  const latRaw = sp.get("lat");
  const lonRaw = sp.get("lon");
  const radiusRaw = sp.get("radius_m");
  const limitRaw = sp.get("limit");

  const lat = latRaw !== null ? Number(latRaw) : undefined;
  const lon = lonRaw !== null ? Number(lonRaw) : undefined;

  const res = await fetchReclaimBuses({
    system,
    route,
    bus,
    lat: Number.isFinite(lat) ? lat : undefined,
    lon: Number.isFinite(lon) ? lon : undefined,
    radiusM: radiusRaw ? Math.min(5000, Math.max(50, Number(radiusRaw))) : undefined,
    limit: limitRaw ? Math.min(100, Math.max(1, Number(limitRaw))) : 60,
  });

  if (!res.ok || !res.data) {
    return NextResponse.json(res, { status: res.status ?? 503 });
  }

  const raw = res.data as {
    system?: string;
    feed_age_s?: number;
    matched?: number;
    note?: string;
    buses?: Array<{
      bus?: string;
      route?: string;
      route_id?: string;
      trip_id?: string;
      lat?: number;
      lon?: number;
      bearing?: number;
      fix_age_s?: number;
      status?: string;
      ac?: boolean;
      electric?: boolean;
      service_type?: string;
      map?: string;
    }>;
  };

  const feedAgeS = typeof raw.feed_age_s === "number" ? raw.feed_age_s : null;
  const feedIsStale = feedAgeS !== null && feedAgeS > STALE_FEED_SECONDS;

  const vehicles: LiveBusVehicle[] = (raw.buses ?? [])
    .filter((b) => typeof b.lat === "number" && typeof b.lon === "number")
    .map((b) => {
      const fixAge = typeof b.fix_age_s === "number" ? b.fix_age_s : 999999;
      return {
        busId: b.bus ?? "unknown",
        route: b.route ?? null,
        routeId: b.route_id ?? null,
        tripId: b.trip_id ?? null,
        lat: b.lat as number,
        lon: b.lon as number,
        bearing: typeof b.bearing === "number" ? b.bearing : null,
        fixAgeSeconds: fixAge,
        status: b.status ?? null,
        serviceClass: b.service_type ?? (b.ac ? "AC" : null),
        electricVerified: b.electric === true,
        isStale: feedIsStale || fixAge > STALE_FIX_SECONDS,
        mapLink: b.map ?? null,
      };
    });

  return NextResponse.json({
    ok: true,
    system: raw.system ?? system ?? null,
    feedAgeSeconds: feedAgeS,
    feedIsStale,
    matched: raw.matched ?? vehicles.length,
    vehicles,
    note: raw.note ?? null,
    fetchedAt: res.fetchedAt,
    cached: res.cached,
  });
}
