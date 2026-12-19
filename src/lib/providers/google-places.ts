import "server-only";

import { getServerConfig } from "@/lib/config/env";
import { reserveGoogleQuota } from "@/lib/utils/quota-guard";

export interface PlaceSuggestion {
  id: string;
  name: string;
  secondaryText: string;
  fullText: string;
  source: "google" | "reclaim";
  lat?: number;
  lon?: number;
}

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const autocompleteCache = new Map<string, CacheEntry<PlaceSuggestion[]>>();
const detailsCache = new Map<string, CacheEntry<{ lat: number; lon: number; name: string; address: string }>>();
const geocodeCache = new Map<string, CacheEntry<{ address: string; city: string | null }>>();

const TEN_MIN_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export async function googlePlacesAutocomplete(params: {
  input: string;
  sessionToken?: string;
  biasLat?: number;
  biasLon?: number;
}): Promise<{ ok: boolean; suggestions: PlaceSuggestion[]; cached?: boolean; error?: string }> {
  const { googleMapsApiKey } = getServerConfig();
  if (!googleMapsApiKey) {
    return { ok: false, suggestions: [], error: "Google Places not configured" };
  }

  const trimmed = params.input.trim();
  if (trimmed.length < 3) {
    return { ok: true, suggestions: [] };
  }

  const cacheKey = `${trimmed.toLowerCase()}|${params.biasLat?.toFixed(2) ?? ""}|${params.biasLon?.toFixed(2) ?? ""}`;
  const hit = autocompleteCache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    return { ok: true, suggestions: hit.value, cached: true };
  }

  const quota = reserveGoogleQuota("places");
  if (!quota.allowed) {
    return { ok: false, suggestions: [], error: quota.reason };
  }

  const body: Record<string, unknown> = {
    input: trimmed,
    languageCode: "en",
  };
  if (params.sessionToken) {
    body.sessionToken = params.sessionToken;
  }
  if (typeof params.biasLat === "number" && typeof params.biasLon === "number") {
    body.locationBias = {
      circle: {
        center: { latitude: params.biasLat, longitude: params.biasLon },
        radius: 50000,
      },
    };
  }

  try {
    const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": googleMapsApiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json()) as {
      suggestions?: Array<{
        placePrediction?: {
          placeId?: string;
          text?: { text?: string };
          structuredFormat?: {
            mainText?: { text?: string };
            secondaryText?: { text?: string };
          };
        };
      }>;
      error?: { message?: string };
    };

    if (!res.ok || data.error) {
      return { ok: false, suggestions: [], error: data.error?.message || `Places HTTP ${res.status}` };
    }

    const suggestions: PlaceSuggestion[] = (data.suggestions ?? [])
      .map((s) => s.placePrediction)
      .filter((p): p is NonNullable<typeof p> => Boolean(p?.placeId))
      .slice(0, 6)
      .map((p) => ({
        id: p.placeId!,
        name: p.structuredFormat?.mainText?.text || p.text?.text || "Place",
        secondaryText: p.structuredFormat?.secondaryText?.text || "",
        fullText: p.text?.text || p.structuredFormat?.mainText?.text || "Place",
        source: "google" as const,
      }));

    autocompleteCache.set(cacheKey, { value: suggestions, expiresAt: Date.now() + TEN_MIN_MS });
    return { ok: true, suggestions, cached: false };
  } catch (err) {
    return {
      ok: false,
      suggestions: [],
      error: err instanceof Error ? err.message : "Places lookup failed",
    };
  }
}

export async function googlePlaceDetails(params: {
  placeId: string;
  sessionToken?: string;
}): Promise<{ ok: boolean; place: { lat: number; lon: number; name: string; address: string } | null; error?: string }> {
  const { googleMapsApiKey } = getServerConfig();
  if (!googleMapsApiKey) {
    return { ok: false, place: null, error: "Google Places not configured" };
  }

  const hit = detailsCache.get(params.placeId);
  if (hit && hit.expiresAt > Date.now()) {
    return { ok: true, place: hit.value };
  }

  const quota = reserveGoogleQuota("places");
  if (!quota.allowed) {
    return { ok: false, place: null, error: quota.reason };
  }

  const qs = params.sessionToken
    ? `?sessionToken=${encodeURIComponent(params.sessionToken)}`
    : "";

  try {
    const res = await fetch(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(params.placeId)}${qs}`,
      {
        headers: {
          "X-Goog-Api-Key": googleMapsApiKey,
          "X-Goog-FieldMask": "location,displayName,formattedAddress",
        },
        signal: AbortSignal.timeout(8000),
      }
    );
    const data = (await res.json()) as {
      location?: { latitude: number; longitude: number };
      displayName?: { text?: string };
      formattedAddress?: string;
      error?: { message?: string };
    };
    if (!res.ok || data.error || !data.location) {
      return { ok: false, place: null, error: data.error?.message || `Place details HTTP ${res.status}` };
    }

    const place = {
      lat: data.location.latitude,
      lon: data.location.longitude,
      name: data.displayName?.text || data.formattedAddress || "Selected place",
      address: data.formattedAddress || "",
    };
    detailsCache.set(params.placeId, { value: place, expiresAt: Date.now() + DAY_MS });
    return { ok: true, place };
  } catch (err) {
    return {
      ok: false,
      place: null,
      error: err instanceof Error ? err.message : "Place details lookup failed",
    };
  }
}

export async function googleReverseGeocode(params: {
  lat: number;
  lon: number;
}): Promise<{ ok: boolean; address: string | null; city: string | null; cached?: boolean; error?: string }> {
  const { googleMapsApiKey } = getServerConfig();
  if (!googleMapsApiKey) {
    return { ok: false, address: null, city: null, error: "Geocoding not configured" };
  }

  // Round to ~55m so micro GPS jitter always hits cache ($0 extra!)
  const cacheKey = `${params.lat.toFixed(3)},${params.lon.toFixed(3)}`;
  const hit = geocodeCache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    return { ok: true, address: hit.value.address, city: hit.value.city, cached: true };
  }

  const quota = reserveGoogleQuota("geocode");
  if (!quota.allowed) {
    return { ok: false, address: null, city: null, error: quota.reason };
  }

  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${params.lat},${params.lon}&key=${encodeURIComponent(googleMapsApiKey)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const data = (await res.json()) as {
      status?: string;
      error_message?: string;
      results?: Array<{
        formatted_address?: string;
        address_components?: Array<{ long_name: string; types: string[] }>;
      }>;
    };
    if (!res.ok || data.status !== "OK" || !data.results?.[0]) {
      return { ok: false, address: null, city: null, error: data.error_message || `Geocode status ${data.status}` };
    }
    const first = data.results[0];
    const cityComp = first.address_components?.find(
      (c) => c.types.includes("locality") || c.types.includes("administrative_area_level_2")
    );
    const val = {
      address: first.formatted_address || `${params.lat.toFixed(4)}, ${params.lon.toFixed(4)}`,
      city: cityComp?.long_name ?? null,
    };
    geocodeCache.set(cacheKey, { value: val, expiresAt: Date.now() + DAY_MS });
    return { ok: true, address: val.address, city: val.city, cached: false };
  } catch (err) {
    return {
      ok: false,
      address: null,
      city: null,
      error: err instanceof Error ? err.message : "Reverse geocode failed",
    };
  }
}
