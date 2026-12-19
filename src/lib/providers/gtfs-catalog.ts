import "server-only";

import { SEED_CITIES } from "@/lib/config/cities";
import { getServerConfig } from "@/lib/config/env";
import { fetchReclaimSystems } from "@/lib/providers/reclaim";
import type {
  CityCoverageRecord,
  GtfsCatalogFeed,
  ReclaimSystem,
} from "@/lib/types/mobility";

export interface GtfsCatalogPayload {
  generated: string;
  repository: string;
  feeds: GtfsCatalogFeed[];
}

interface CatalogCache {
  expiresAt: number;
  data: GtfsCatalogPayload;
  fetchedAt: string;
}

let catalogCache: CatalogCache | null = null;
const CATALOG_TTL_MS = 15 * 60 * 1000;

export async function fetchGtfsCatalog(): Promise<{
  ok: boolean;
  data: GtfsCatalogPayload | null;
  fetchedAt: string;
  error?: string;
}> {
  if (catalogCache && catalogCache.expiresAt > Date.now()) {
    return {
      ok: true,
      data: catalogCache.data,
      fetchedAt: catalogCache.fetchedAt,
    };
  }

  const { reclaimGtfsCatalogUrl, userAgent } = getServerConfig();
  const fetchedAt = new Date().toISOString();
  try {
    const res = await fetch(reclaimGtfsCatalogUrl, {
      headers: {
        Accept: "application/json",
        "User-Agent": userAgent,
      },
      next: { revalidate: 900 },
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      return {
        ok: false,
        data: null,
        fetchedAt,
        error: `GTFS catalog returned HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as GtfsCatalogPayload;
    catalogCache = {
      data,
      fetchedAt,
      expiresAt: Date.now() + CATALOG_TTL_MS,
    };
    return { ok: true, data, fetchedAt };
  } catch (err) {
    return {
      ok: false,
      data: null,
      fetchedAt,
      error:
        err instanceof Error ? err.message : "Failed to reach GTFS catalog",
    };
  }
}

export interface CoverageRegistryResponse {
  cities: CityCoverageRecord[];
  totalSystemsDiscovered: number;
  totalLiveSystems: number;
  totalGtfsFeeds: number;
  catalogGeneratedAt: string | null;
  fetchedAt: string;
  systemsError?: string;
  catalogError?: string;
  otherLiveSystems: Array<{
    id: string;
    name: string;
    state: string;
    live_buses: boolean;
    live_arrivals: boolean;
  }>;
}

export async function buildCoverageRegistry(): Promise<CoverageRegistryResponse> {
  const [systemsRes, catalogRes] = await Promise.all([
    fetchReclaimSystems(),
    fetchGtfsCatalog(),
  ]);

  const systems: ReclaimSystem[] = systemsRes.data?.systems ?? [];
  const feeds: GtfsCatalogFeed[] = catalogRes.data?.feeds ?? [];
  const catalogGeneratedAt = catalogRes.data?.generated ?? null;
  const fetchedAt = new Date().toISOString();

  const cities: CityCoverageRecord[] = SEED_CITIES.map((seed) => {
    const matchedSystems = systems.filter(
      (s) =>
        s.id === seed.reclaimSystemId ||
        (seed.fallbackStateLiveSystemId &&
          s.id === seed.fallbackStateLiveSystemId) ||
        (s.city && s.city.toLowerCase() === seed.name.toLowerCase())
    );

    const primarySystem =
      matchedSystems.find((s) => s.id === seed.reclaimSystemId) ?? null;

    const matchedFeeds = feeds.filter((f) =>
      seed.feedMatchPrefixes.some(
        (prefix) => f.id === prefix || f.id.startsWith(`${prefix}-`)
      )
    );

    const busFeeds = matchedFeeds.filter((f) => f.modes.includes("bus"));
    const metroFeeds = matchedFeeds.filter((f) => f.modes.includes("metro"));
    const railFeeds = matchedFeeds.filter((f) => f.modes.includes("rail"));

    const hasFeedBusRt = busFeeds.some(
      (f) => Boolean(f.realtime?.vehicle_positions)
    );
    const liveBusPositions = Boolean(
      primarySystem?.live_buses || hasFeedBusRt
    );
    const liveArrivals = Boolean(
      primarySystem?.live_arrivals ||
        busFeeds.some((f) => Boolean(f.realtime?.trip_updates))
    );
    const serviceAlerts = Boolean(
      primarySystem?.alerts ||
        matchedFeeds.some((f) => Boolean(f.realtime?.service_alerts))
    );

    const licenceWarnings: string[] = [];
    for (const feed of matchedFeeds) {
      if (!feed.source?.licence) {
        licenceWarnings.push(
          `${feed.name}: source licence unspecified (${feed.source?.name ?? "unknown source"}). Do not assume unrestricted redistribution.`
        );
      }
      if (
        feed.source?.name?.toLowerCase().includes("chalo") ||
        feed.note?.toLowerCase().includes("unofficial")
      ) {
        licenceWarnings.push(
          `${feed.name}: unofficial / community-compiled schedule dataset.`
        );
      }
    }

    if (
      primarySystem?.live_buses &&
      busFeeds.length > 0 &&
      !hasFeedBusRt
    ) {
      licenceWarnings.push(
        `API discrepancy noted: /transit/v1/systems reports live_buses=true for ${primarySystem.name}, while the static GTFS catalog lists realtime=null. Live bus freshness is verified per request.`
      );
    }

    const totalRoutes = matchedFeeds.reduce((sum, f) => sum + (f.routes || 0), 0);
    const totalStops = matchedFeeds.reduce((sum, f) => sum + (f.stops || 0), 0);
    const totalTrips = matchedFeeds.reduce((sum, f) => sum + (f.trips || 0), 0);

    return {
      slug: seed.slug,
      name: seed.name,
      state: seed.state,
      center: seed.center,
      defaultZoom: seed.defaultZoom,
      reclaimSystemId: seed.reclaimSystemId,
      fallbackStateLiveSystemId: seed.fallbackStateLiveSystemId ?? null,
      tagline: seed.tagline,
      sampleOdPairs: seed.sampleOdPairs,
      capabilities: {
        busNetwork: Boolean(primarySystem || busFeeds.length > 0),
        busScheduleState:
          busFeeds.length > 0 || primarySystem?.timetable_tools
            ? liveArrivals
              ? "LIVE"
              : "SCHEDULED"
            : systemsRes.ok
            ? "UNAVAILABLE"
            : "UNAVAILABLE",
        metro: metroFeeds.length > 0,
        metroScheduleState:
          metroFeeds.length > 0 ? "SCHEDULED" : "UNAVAILABLE",
        suburbanRail: railFeeds.length > 0,
        liveBusPositions,
        liveArrivals,
        serviceAlerts,
        fareSourceState: "UNAVAILABLE",
        fareNote: seed.fareNote,
      },
      licenceWarnings: Array.from(new Set(licenceWarnings)),
      matchedSystems,
      matchedFeeds,
      catalogGeneratedAt,
      lastCheckedAt: fetchedAt,
      totalRoutes,
      totalStops,
      totalTrips,
    };
  });

  const seedIds = new Set(SEED_CITIES.map((c) => c.reclaimSystemId));
  const otherLiveSystems = systems
    .filter((s) => (s.live_buses || s.live_arrivals) && !seedIds.has(s.id))
    .map((s) => ({
      id: s.id,
      name: s.name,
      state: s.state || "Multi-state",
      live_buses: s.live_buses,
      live_arrivals: s.live_arrivals,
    }));

  return {
    cities,
    totalSystemsDiscovered: systems.length,
    totalLiveSystems: systems.filter((s) => s.live_buses || s.live_arrivals)
      .length,
    totalGtfsFeeds: feeds.length,
    catalogGeneratedAt,
    fetchedAt,
    systemsError: systemsRes.error,
    catalogError: catalogRes.error,
    otherLiveSystems,
  };
}
