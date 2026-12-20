import { NextResponse } from "next/server";
import { isGoogleMapJsConfigured } from "@/lib/config/env";
import { getGoogleRoutesStatus } from "@/lib/providers/google-routes";
import { buildCoverageRegistry } from "@/lib/providers/gtfs-catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  const registry = await buildCoverageRegistry();
  const google = getGoogleRoutesStatus();

  return NextResponse.json({
    ok: true,
    app: "RouteWise",
    stage: 1,
    timestamp: new Date().toISOString(),
    providers: {
      openFreeMap: {
        name: "OpenFreeMap + OpenStreetMap",
        requiresKey: false,
        state: "READY",
        note: "Activates interactive MapLibre GL JS viewport in Stage 2.",
      },
      reclaimTransit: {
        name: "Reclaim City Transit API",
        requiresKey: false,
        state: registry.systemsError ? "UNAVAILABLE" : "LIVE",
        systemsDiscovered: registry.totalSystemsDiscovered,
        liveSystems: registry.totalLiveSystems,
        error: registry.systemsError ?? null,
      },
      reclaimGtfsCatalog: {
        name: "Reclaim GTFS Feed Catalog",
        requiresKey: false,
        state: registry.catalogError ? "UNAVAILABLE" : "SCHEDULED",
        feedsDiscovered: registry.totalGtfsFeeds,
        catalogGeneratedAt: registry.catalogGeneratedAt,
        error: registry.catalogError ?? null,
      },
      googleRoutes: {
        name: "Google Routes API",
        requiresKey: true,
        envVarName: google.envVarName,
        configured: google.configured,
        state: google.state,
        note: google.message,
      },
      googleMapsJs: {
        name: "Google Maps JavaScript API",
        requiresKey: true,
        envVarName: "NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY",
        configured: isGoogleMapJsConfigured(),
        state: isGoogleMapJsConfigured() ? "READY" : "UNAVAILABLE",
      },
    },
  });
}
