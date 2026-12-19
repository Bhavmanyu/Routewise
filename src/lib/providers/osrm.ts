import "server-only";

import { getServerConfig } from "@/lib/config/env";
import { haversineDistanceKm } from "@/lib/utils/polyline";

export interface OsrmRouteResult {
  ok: boolean;
  profile: "driving" | "walking" | "cycling";
  distanceM: number | null;
  durationMin: number | null;
  geometry: Array<[number, number]> | null; // [lon, lat]
  source: string;
  isFallbackEstimate: boolean;
  note?: string;
}

const cache = new Map<string, { expiresAt: number; value: OsrmRouteResult }>();
const FIVE_MIN_MS = 5 * 60 * 1000;

/**
 * Fetches real road-snapped route geometry from OSRM public server (no API key).
 * Remember: OSRM public routing has NO live traffic — durations are explicitly
 * marked ESTIMATED. Falls back gracefully to straight-line * road-tortuosity
 * factor when OSRM is unreachable, always flagging `isFallbackEstimate: true`.
 */
export async function fetchOsrmRoute(params: {
  profile: "driving" | "walking" | "cycling";
  from: { lat: number; lon: number };
  to: { lat: number; lon: number };
}): Promise<OsrmRouteResult> {
  const key = `${params.profile}:${params.from.lat.toFixed(4)},${params.from.lon.toFixed(4)}:${params.to.lat.toFixed(4)},${params.to.lon.toFixed(4)}`;
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.value;
  }

  const { userAgent } = getServerConfig();
  const base = "https://router.project-osrm.org/route/v1";
  const url = `${base}/${params.profile}/${params.from.lon},${params.from.lat};${params.to.lon},${params.to.lat}?overview=simplified&geometries=geojson`;

  try {
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": userAgent,
      },
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) {
      throw new Error(`OSRM HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      code?: string;
      routes?: Array<{
        distance: number;
        duration: number;
        geometry?: { coordinates?: Array<[number, number]> };
      }>;
    };

    const route = data.routes?.[0];
    if (data.code !== "Ok" || !route) {
      throw new Error(`OSRM code ${data.code ?? "unknown"}`);
    }

    // OSRM demo server's `driving` profile has no live congestion.
    // For Indian urban roads, we explicitly disclose no live traffic is applied.
    const result: OsrmRouteResult = {
      ok: true,
      profile: params.profile,
      distanceM: route.distance,
      durationMin: Math.max(1, Math.round(route.duration / 60)),
      geometry: route.geometry?.coordinates ?? [
        [params.from.lon, params.from.lat],
        [params.to.lon, params.to.lat],
      ],
      source: "OSRM / OpenStreetMap road network (no live traffic)",
      isFallbackEstimate: false,
    };
    cache.set(key, { value: result, expiresAt: Date.now() + FIVE_MIN_MS });
    return result;
  } catch (err) {
    const straightKm = haversineDistanceKm(params.from, params.to);
    const tortuosity = params.profile === "walking" ? 1.24 : 1.32;
    const estDistKm = straightKm * tortuosity;
    const speedKmph =
      params.profile === "walking"
        ? 4.6
        : params.profile === "cycling"
        ? 14
        : 22;

    const fallback: OsrmRouteResult = {
      ok: false,
      profile: params.profile,
      distanceM: Math.round(estDistKm * 1000),
      durationMin: Math.max(1, Math.round((estDistKm / speedKmph) * 60)),
      geometry: [
        [params.from.lon, params.from.lat],
        [params.to.lon, params.to.lat],
      ],
      source: "Distance estimate (OSRM unavailable)",
      isFallbackEstimate: true,
      note:
        err instanceof Error
          ? `OSRM unavailable (${err.message}); straight-line × ${tortuosity} estimate used.`
          : "OSRM unavailable; estimated distance used.",
    };
    return fallback;
  }
}
