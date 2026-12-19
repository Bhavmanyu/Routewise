import "server-only";

import { getServerConfig } from "@/lib/config/env";
import type { ReclaimSystem } from "@/lib/types/mobility";

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();

export interface ProviderResult<T> {
  ok: boolean;
  data: T | null;
  fetchedAt: string;
  cached: boolean;
  status?: number;
  error?: string;
}

async function fetchJsonWithCache<T>(
  url: string,
  ttlMs: number
): Promise<ProviderResult<T>> {
  const now = Date.now();
  const existing = memoryCache.get(url) as CacheEntry<T> | undefined;
  if (existing && existing.expiresAt > now) {
    return {
      ok: true,
      data: existing.value,
      fetchedAt: new Date(existing.expiresAt - ttlMs).toISOString(),
      cached: true,
    };
  }

  const pending = inFlight.get(url) as Promise<ProviderResult<T>> | undefined;
  if (pending) {
    return pending;
  }

  const { userAgent } = getServerConfig();
  const promise = (async (): Promise<ProviderResult<T>> => {
    const fetchedAt = new Date().toISOString();
    try {
      const res = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": userAgent,
        },
        next: { revalidate: Math.max(15, Math.floor(ttlMs / 1000)) },
        signal: AbortSignal.timeout(12000),
      });

      if (!res.ok) {
        let message = `Reclaim City returned HTTP ${res.status}`;
        try {
          const errBody = (await res.json()) as { error?: string };
          if (errBody?.error) message = errBody.error;
        } catch {
          // ignore non-JSON error body
        }
        return {
          ok: false,
          data: null,
          fetchedAt,
          cached: false,
          status: res.status,
          error:
            res.status === 429
              ? "Rate limit reached on Reclaim City API (120 req/min). Please retry shortly."
              : message,
        };
      }

      const data = (await res.json()) as T;
      memoryCache.set(url, {
        value: data,
        expiresAt: Date.now() + ttlMs,
      });

      return {
        ok: true,
        data,
        fetchedAt,
        cached: false,
        status: res.status,
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to reach Reclaim City API";
      return {
        ok: false,
        data: null,
        fetchedAt,
        cached: false,
        error: message,
      };
    } finally {
      inFlight.delete(url);
    }
  })();

  inFlight.set(url, promise);
  return promise;
}

export interface ReclaimSystemsResponse {
  count: number;
  systems: ReclaimSystem[];
  note?: string;
}

const TEN_MINUTES_MS = 10 * 60 * 1000;
const FIFTEEN_SECONDS_MS = 15 * 1000;

export async function fetchReclaimSystems(query?: {
  query?: string;
  lat?: number;
  lon?: number;
}): Promise<ProviderResult<ReclaimSystemsResponse>> {
  const { reclaimTransitBase } = getServerConfig();
  const params = new URLSearchParams();
  if (query?.query) params.set("query", query.query);
  if (typeof query?.lat === "number") params.set("lat", String(query.lat));
  if (typeof query?.lon === "number") params.set("lon", String(query.lon));
  const qs = params.toString();
  const url = `${reclaimTransitBase}/systems${qs ? `?${qs}` : ""}`;
  return fetchJsonWithCache<ReclaimSystemsResponse>(url, TEN_MINUTES_MS);
}

export async function fetchReclaimStops(params: {
  system?: string;
  q?: string;
  lat?: number;
  lon?: number;
  limit?: number;
}) {
  const { reclaimTransitBase } = getServerConfig();
  const sp = new URLSearchParams();
  if (params.system) sp.set("system", params.system);
  if (params.q) sp.set("q", params.q);
  if (typeof params.lat === "number") sp.set("lat", String(params.lat));
  if (typeof params.lon === "number") sp.set("lon", String(params.lon));
  if (params.limit) sp.set("limit", String(params.limit));
  return fetchJsonWithCache<Record<string, unknown>>(
    `${reclaimTransitBase}/stops?${sp.toString()}`,
    FIFTEEN_SECONDS_MS
  );
}

export async function fetchReclaimPlan(params: {
  system?: string;
  from: string;
  to: string;
  time?: string;
}) {
  const { reclaimTransitBase } = getServerConfig();
  const sp = new URLSearchParams();
  if (params.system) sp.set("system", params.system);
  sp.set("from", params.from);
  sp.set("to", params.to);
  if (params.time) sp.set("time", params.time);
  return fetchJsonWithCache<Record<string, unknown>>(
    `${reclaimTransitBase}/plan?${sp.toString()}`,
    FIFTEEN_SECONDS_MS
  );
}

export async function fetchReclaimAlerts(params: {
  system?: string;
  city?: string;
  kind?: "alerts" | "speeds" | "hotspots" | "cameras" | "summary";
  limit?: number;
}) {
  const { reclaimTransitBase } = getServerConfig();
  const sp = new URLSearchParams();
  if (params.system) sp.set("system", params.system);
  if (params.city) sp.set("city", params.city);
  if (params.kind) sp.set("kind", params.kind);
  if (params.limit) sp.set("limit", String(params.limit));
  return fetchJsonWithCache<Record<string, unknown>>(
    `${reclaimTransitBase}/alerts?${sp.toString()}`,
    FIFTEEN_SECONDS_MS
  );
}

export async function fetchReclaimBuses(params: {
  system?: string;
  route?: string;
  bus?: string;
  lat?: number;
  lon?: number;
  radiusM?: number;
  limit?: number;
}) {
  const { reclaimTransitBase } = getServerConfig();
  const sp = new URLSearchParams();
  if (params.system) sp.set("system", params.system);
  if (params.route) sp.set("route", params.route);
  if (params.bus) sp.set("bus", params.bus);
  if (typeof params.lat === "number") sp.set("lat", String(params.lat));
  if (typeof params.lon === "number") sp.set("lon", String(params.lon));
  if (params.radiusM) sp.set("radius_m", String(params.radiusM));
  if (params.limit) sp.set("limit", String(params.limit));
  return fetchJsonWithCache<Record<string, unknown>>(
    `${reclaimTransitBase}/buses?${sp.toString()}`,
    FIFTEEN_SECONDS_MS
  );
}

export async function fetchReclaimDepartures(params: {
  system?: string;
  stop: string;
  time?: string;
  windowMin?: number;
  route?: string;
  limit?: number;
}) {
  const { reclaimTransitBase } = getServerConfig();
  const sp = new URLSearchParams();
  if (params.system) sp.set("system", params.system);
  sp.set("stop", params.stop);
  if (params.time) sp.set("time", params.time);
  if (params.windowMin) sp.set("window_min", String(params.windowMin));
  if (params.route) sp.set("route", params.route);
  if (params.limit) sp.set("limit", String(params.limit));
  return fetchJsonWithCache<Record<string, unknown>>(
    `${reclaimTransitBase}/departures?${sp.toString()}`,
    FIFTEEN_SECONDS_MS
  );
}

export async function fetchReclaimRoute(params: {
  system?: string;
  route: string;
  stop?: string;
  limitStops?: number;
}) {
  const { reclaimTransitBase } = getServerConfig();
  const sp = new URLSearchParams();
  if (params.system) sp.set("system", params.system);
  sp.set("route", params.route);
  if (params.stop) sp.set("stop", params.stop);
  if (params.limitStops) sp.set("limit_stops", String(params.limitStops));
  return fetchJsonWithCache<Record<string, unknown>>(
    `${reclaimTransitBase}/route?${sp.toString()}`,
    TEN_MINUTES_MS
  );
}
