import "server-only";

/**
 * Server-side environment configuration.
 * Never import this file into client components.
 * Secrets are never logged or exposed in API responses.
 */
export function getServerConfig() {
  return {
    reclaimTransitBase:
      process.env.RECLAIM_TRANSIT_API_BASE?.replace(/\/$/, "") ||
      "https://api.reclaim.city/transit/v1",
    reclaimGtfsCatalogUrl:
      process.env.RECLAIM_GTFS_CATALOG_URL ||
      "https://maps.reclaim.city/gtfs/feeds.json",
    googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY?.trim() || "",
    googleMapsJsKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY?.trim() || "",
    googleDailyLimits: {
      routes: Math.max(10, Number(process.env.GOOGLE_DAILY_ROUTES_LIMIT || 250)),
      places: Math.max(10, Number(process.env.GOOGLE_DAILY_PLACES_LIMIT || 400)),
      geocode: Math.max(10, Number(process.env.GOOGLE_DAILY_GEOCODE_LIMIT || 200)),
    },
    userAgent:
      process.env.ROUTEWISE_USER_AGENT ||
      "RouteWise/0.2 (hackathon-prototype; read-only)",
  };
}

export function isGoogleRoutesConfigured(): boolean {
  return Boolean(getServerConfig().googleMapsApiKey);
}

export function isGoogleMapJsConfigured(): boolean {
  return Boolean(getServerConfig().googleMapsJsKey);
}
