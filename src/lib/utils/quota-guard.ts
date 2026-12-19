import "server-only";

import { getServerConfig } from "@/lib/config/env";

export type GoogleBucket = "routes" | "places" | "geocode";

interface DailyCounter {
  day: string;
  used: Record<GoogleBucket, number>;
}

const state: DailyCounter = {
  day: new Date().toISOString().slice(0, 10),
  used: { routes: 0, places: 0, geocode: 0 },
};

const ipWindows = new Map<string, number[]>();
const IP_WINDOW_MS = 60_000;
const IP_MAX_REQ = 30;

function resetIfNewDay() {
  const today = new Date().toISOString().slice(0, 10);
  if (state.day !== today) {
    state.day = today;
    state.used = { routes: 0, places: 0, geocode: 0 };
  }
}

export function checkIpRateLimit(ip: string): { allowed: boolean; retryAfterS?: number } {
  const now = Date.now();
  const key = ip || "local";
  const hits = (ipWindows.get(key) ?? []).filter((t) => now - t < IP_WINDOW_MS);
  if (hits.length >= IP_MAX_REQ) {
    const oldest = hits[0] ?? now;
    return { allowed: false, retryAfterS: Math.ceil((IP_WINDOW_MS - (now - oldest)) / 1000) };
  }
  hits.push(now);
  ipWindows.set(key, hits);
  return { allowed: true };
}

/**
 * Checks AND reserves one call from the server-side daily safety budget.
 * Never logs or exposes API keys.
 */
export function reserveGoogleQuota(bucket: GoogleBucket): {
  allowed: boolean;
  used: number;
  limit: number;
  reason?: string;
} {
  resetIfNewDay();
  const limit = getServerConfig().googleDailyLimits[bucket];
  const current = state.used[bucket];
  if (current >= limit) {
    return {
      allowed: false,
      used: current,
      limit,
      reason: `Daily billing safety cap reached for Google ${bucket} (${current}/${limit}). Falling back to free open providers.`,
    };
  }
  state.used[bucket] = current + 1;
  return { allowed: true, used: state.used[bucket], limit };
}

export function getGoogleQuotaSnapshot() {
  resetIfNewDay();
  const limits = getServerConfig().googleDailyLimits;
  return {
    day: state.day,
    routes: { used: state.used.routes, limit: limits.routes },
    places: { used: state.used.places, limit: limits.places },
    geocode: { used: state.used.geocode, limit: limits.geocode },
  };
}
