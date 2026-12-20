import "server-only";

import { getServerConfig } from "@/lib/config/env";

export interface OpenStreetMapPlace {
  id: string;
  name: string;
  secondaryText: string;
  fullText: string;
  source: "openstreetmap";
  lat: number;
  lon: number;
}

interface NominatimResult {
  place_id: number;
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  namedetails?: { name?: string };
  address?: Record<string, string>;
}

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const placeCache = new Map<string, CacheEntry<OpenStreetMapPlace[]>>();
const reverseCache = new Map<
  string,
  CacheEntry<{ address: string; city: string | null }>
>();
const TEN_MIN_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const REQUEST_INTERVAL_MS = 1000;

let lastRequestAt = 0;
let requestQueue: Promise<void> = Promise.resolve();

function fetchNominatimJson<T>(url: string): Promise<T> {
  const task = requestQueue.then(async () => {
    const waitMs = Math.max(
      0,
      REQUEST_INTERVAL_MS - (Date.now() - lastRequestAt)
    );
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }

    lastRequestAt = Date.now();
    const { userAgent } = getServerConfig();
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": userAgent,
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) {
      throw new Error(`OpenStreetMap geocoding HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  });

  requestQueue = task.then(
    () => undefined,
    () => undefined
  );
  return task;
}

function makeSearchUrl(params: {
  query: string;
  biasLat?: number;
  biasLon?: number;
}): string {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("namedetails", "1");
  url.searchParams.set("limit", "6");
  url.searchParams.set("accept-language", "en");
  url.searchParams.set("q", params.query);
  if (
    typeof params.biasLat === "number" &&
    typeof params.biasLon === "number"
  ) {
    const delta = 0.45;
    url.searchParams.set(
      "viewbox",
      [
        params.biasLon - delta,
        params.biasLat + delta,
        params.biasLon + delta,
        params.biasLat - delta,
      ].join(",")
    );
  }
  return url.toString();
}

function mapResult(result: NominatimResult): OpenStreetMapPlace | null {
  const lat = Number(result.lat);
  const lon = Number(result.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  const fullText = result.display_name?.trim();
  if (!fullText) return null;
  const name =
    result.namedetails?.name?.trim() ||
    result.name?.trim() ||
    fullText.split(",")[0];
  const secondaryText = fullText.startsWith(`${name},`)
    ? fullText.slice(name.length + 1).trim()
    : fullText;

  return {
    id: `openstreetmap:${result.place_id}`,
    name,
    secondaryText,
    fullText,
    source: "openstreetmap",
    lat,
    lon,
  };
}

export async function searchOpenStreetMapPlaces(params: {
  query: string;
  biasLat?: number;
  biasLon?: number;
}): Promise<{ suggestions: OpenStreetMapPlace[]; cached: boolean }> {
  const query = params.query.trim();
  if (query.length < 3) return { suggestions: [], cached: false };

  const cacheKey = `${query.toLowerCase()}|${params.biasLat?.toFixed(1) ?? ""}|${params.biasLon?.toFixed(1) ?? ""}`;
  const cached = placeCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { suggestions: cached.value, cached: true };
  }

  const results = await fetchNominatimJson<NominatimResult[]>(
    makeSearchUrl({ ...params, query })
  );
  const suggestions = (Array.isArray(results) ? results : [])
    .map(mapResult)
    .filter((place): place is OpenStreetMapPlace => place !== null);
  placeCache.set(cacheKey, {
    value: suggestions,
    expiresAt: Date.now() + TEN_MIN_MS,
  });
  return { suggestions, cached: false };
}

export async function geocodeOpenStreetMap(query: string): Promise<{
  lat: number;
  lon: number;
  name: string;
} | null> {
  const coordinateMatch = query.trim().match(
    /^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/
  );
  if (coordinateMatch) {
    const lat = Number(coordinateMatch[1]);
    const lon = Number(coordinateMatch[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return { lat, lon, name: query.trim() };
    }
  }

  const result = await searchOpenStreetMapPlaces({ query });
  const place = result.suggestions[0];
  return place
    ? { lat: place.lat, lon: place.lon, name: place.name }
    : null;
}

export async function reverseGeocodeOpenStreetMap(params: {
  lat: number;
  lon: number;
}): Promise<{ address: string; city: string | null }> {
  const cacheKey = `${params.lat.toFixed(3)},${params.lon.toFixed(3)}`;
  const cached = reverseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("zoom", "18");
  url.searchParams.set("accept-language", "en");
  url.searchParams.set("lat", String(params.lat));
  url.searchParams.set("lon", String(params.lon));

  const result = await fetchNominatimJson<NominatimResult>(
    url.toString()
  );
  const address = result.display_name?.trim();
  if (!address) throw new Error("OpenStreetMap returned no address.");

  const parts = result.address ?? {};
  const city =
    parts.city ??
    parts.town ??
    parts.village ??
    parts.municipality ??
    parts.county ??
    null;
  const value = { address, city };
  reverseCache.set(cacheKey, { value, expiresAt: Date.now() + DAY_MS });
  return value;
}
