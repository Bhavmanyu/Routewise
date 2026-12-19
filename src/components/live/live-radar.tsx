"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Bus,
  Gauge,
  Pause,
  Play,
  Radio,
  Search,
} from "lucide-react";
import { WorkspaceRail } from "@/components/layout/workspace-rail";
import { SmartMap } from "@/components/map/smart-map";
import { DataStateBadge } from "@/components/ui/data-state-badge";
import type { CityCoverageRecord, LiveBusVehicle } from "@/lib/types/mobility";
import { formatAgeSeconds } from "@/lib/utils/format";

interface DepartureRow {
  at: string;
  route: string;
  towards?: string;
  ride_to_last_stop_min?: number;
}

interface SummaryPayload {
  datasets?: {
    alerts?: { active?: number; from?: string };
    speeds?: {
      city_median_kmph_now?: number;
      city_median_kmph_by_hour?: number[];
    };
  };
}

export function LiveRadar({
  cities,
  initialCitySlug,
  otherLiveSystems,
}: {
  cities: CityCoverageRecord[];
  initialCitySlug: string;
  otherLiveSystems: Array<{ id: string; name: string; state: string }>;
}) {
  const [citySlug, setCitySlug] = useState(
    cities.some((c) => c.slug === initialCitySlug)
      ? initialCitySlug
      : cities[0]?.slug ?? "bengaluru"
  );
  const city = cities.find((c) => c.slug === citySlug) ?? cities[0];

  const [polling, setPolling] = useState(true);
  const [vehicles, setVehicles] = useState<LiveBusVehicle[]>([]);
  const [feedAgeS, setFeedAgeS] = useState<number | null>(null);
  const [feedStale, setFeedStale] = useState(false);
  const [matched, setMatched] = useState(0);
  const [busError, setBusError] = useState<string | null>(null);
  const [routeFilter, setRouteFilter] = useState("");
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const [summary, setSummary] = useState<SummaryPayload | null>(null);
  const [alertTexts, setAlertTexts] = useState<Array<{ place?: string; text?: string }>>([]);

  // Stop departures lookup
  const [stopQuery, setStopQuery] = useState(
    city?.sampleOdPairs[0]?.from ?? ""
  );
  const [departures, setDepartures] = useState<DepartureRow[]>([]);
  const [depNote, setDepNote] = useState<string | null>(null);
  const [depLoading, setDepLoading] = useState(false);

  // Sync stopQuery when switching cities
  useEffect(() => {
    setStopQuery(city?.sampleOdPairs[0]?.from ?? "");
    setDepartures([]);
    setDepNote(null);
    setRouteFilter("");
  }, [city]);

  // 15s bounded polling for active live radar view
  useEffect(() => {
    if (!city?.reclaimSystemId) return;
    let cancelled = false;

    const loadBuses = async () => {
      if (document.hidden) return;
      if (!city.capabilities.liveBusPositions) {
        setVehicles([]);
        setFeedAgeS(null);
        setFeedStale(false);
        setMatched(0);
        setBusError(null);
        return;
      }
      try {
        const sp = new URLSearchParams({
          system: city.reclaimSystemId!,
          limit: "80",
        });
        if (routeFilter.trim()) {
          sp.set("route", routeFilter.trim());
        } else {
          sp.set("lat", String(city.center.lat));
          sp.set("lon", String(city.center.lon));
          sp.set("radius_m", "5000");
        }
        const res = await fetch(`/api/transit/buses?${sp.toString()}`);
        const data = await res.json();
        if (cancelled) return;
        if (!data.ok) {
          setBusError(data.error || "Live vehicle feed unavailable.");
          return;
        }
        setBusError(null);
        setVehicles(data.vehicles ?? []);
        setFeedAgeS(data.feedAgeSeconds ?? null);
        setFeedStale(Boolean(data.feedIsStale));
        setMatched(data.matched ?? (data.vehicles?.length ?? 0));
        setLastUpdated(new Date().toLocaleTimeString("en-IN"));
      } catch (err) {
        if (!cancelled) {
          setBusError(
            err instanceof Error ? err.message : "Failed to poll live buses."
          );
        }
      }
    };

    void loadBuses();
    if (!polling || !city.capabilities.liveBusPositions) return;
    const timer = setInterval(loadBuses, 15000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [city, polling, routeFilter]);

  // Load city summary speeds & alerts once per city
  useEffect(() => {
    if (!city?.reclaimSystemId) return;
    let cancelled = false;
    (async () => {
      try {
        const [sumRes, alRes] = await Promise.all([
          fetch(`/api/transit/alerts?system=${encodeURIComponent(city.reclaimSystemId!)}&kind=summary`),
          fetch(`/api/transit/alerts?system=${encodeURIComponent(city.reclaimSystemId!)}&kind=alerts&limit=4`),
        ]);
        const sumJson = await sumRes.json();
        const alJson = await alRes.json();
        if (cancelled) return;
        setSummary(sumJson?.ok ? (sumJson.data as SummaryPayload) : null);
        const feats = Array.isArray(alJson?.data?.features)
          ? (alJson.data.features as Array<{ properties?: { place?: string; text?: string } }>)
          : [];
        setAlertTexts(
          feats
            .map((f) => ({
              place: f.properties?.place,
              text: f.properties?.text?.replace(/\n+/g, " ").slice(0, 140),
            }))
            .filter((x) => x.text)
        );
      } catch {
        if (!cancelled) {
          setSummary(null);
          setAlertTexts([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [city]);

  const loadDepartures = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!stopQuery.trim() || !city?.reclaimSystemId) return;
    setDepLoading(true);
    try {
      const res = await fetch(
        `/api/transit/departures?system=${encodeURIComponent(city.reclaimSystemId)}&stop=${encodeURIComponent(stopQuery.trim())}&limit=8`
      );
      const json = await res.json();
      const rows = (json?.data?.timetable?.departures ?? []) as DepartureRow[];
      setDepartures(rows);
      setDepNote(json?.data?.live?.note ?? null);
    } catch {
      setDepartures([]);
    } finally {
      setDepLoading(false);
    }
  };

  const hourlySpeeds = summary?.datasets?.speeds?.city_median_kmph_by_hour ?? [];
  const maxSpeed = hourlySpeeds.length ? Math.max(...hourlySpeeds, 40) : 40;
  const nowSpeed = summary?.datasets?.speeds?.city_median_kmph_now ?? null;

  return (
    <div className="relative flex h-screen w-screen overflow-hidden bg-[#09090B]">
      <WorkspaceRail />

      {/* Flush Collapsible Live Telemetry Drawer */}
      <aside className="rw-scroll z-30 flex h-[48vh] w-full flex-col space-y-4 overflow-y-auto border-t border-white/[0.08] bg-[#0F0F13] p-4 max-lg:fixed max-lg:right-0 max-lg:bottom-14 max-lg:left-0 lg:h-full lg:w-[372px] lg:shrink-0 lg:border-t-0 lg:border-r lg:border-white/[0.08]">
        <div>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.12em] text-zinc-500 uppercase">
              <Radio className="h-3.5 w-3.5 text-emerald-400" /> Live Radar
            </span>
            {lastUpdated && (
              <span className="font-mono text-[10px] text-zinc-500">
                Polled {lastUpdated}
              </span>
            )}
          </div>
          <h1 className="mt-1 text-xl font-medium tracking-tight text-zinc-50">
            Transit telemetry &amp; arrivals
          </h1>
        </div>

        {/* City Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {cities.map((c) => {
            const active = c.slug === citySlug;
            return (
              <button
                key={c.slug}
                type="button"
                onClick={() => setCitySlug(c.slug)}
                className={`relative rounded-full border px-3 py-1 text-xs font-medium transition ${
                  active
                    ? "border-transparent text-zinc-950"
                    : "border-white/[0.08] text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="rw-live-city-pill"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-zinc-100"
                  />
                )}
                <span className="relative z-10">{c.name}</span>
              </button>
            );
          })}
        </div>

        {/* Stale or Error warnings */}
        {feedStale && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              <strong>Stale feed warning:</strong> Latest upstream GPS timestamp is{" "}
              {formatAgeSeconds(feedAgeS ?? 0)}. Vehicles are rendered in amber and{" "}
              not animated as live.
            </span>
          </div>
        )}
        {busError && (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-zinc-400">
            {busError}
          </div>
        )}

        {/* Route filter */}
        {city?.capabilities.liveBusPositions && (
          <div className="flex items-center gap-2">
            <input
              value={routeFilter}
              onChange={(e) => setRouteFilter(e.target.value)}
              placeholder="Filter by route (e.g. 500-D)"
              className="flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-white/25 focus:outline-none"
            />
            {routeFilter && (
              <button
                type="button"
                onClick={() => setRouteFilter("")}
                className="text-xs text-zinc-400 hover:text-white"
              >
                Clear
              </button>
            )}
          </div>
        )}

        {/* Live Median Bus Speed 24h Chart (when available!) */}
        {hourlySpeeds.length === 24 && (
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                <Gauge className="h-3.5 w-3.5 text-emerald-400" />
                City median bus speed
              </span>
              <span className="rw-tabular font-mono text-sm font-semibold text-emerald-300">
                {nowSpeed !== null ? `${nowSpeed.toFixed(1)} km/h` : "—"}
              </span>
            </div>
            <div
              className="mt-3 flex h-16 items-end gap-1"
              role="img"
              aria-label="24-hour median bus speed profile"
            >
              {hourlySpeeds.map((sp, hr) => (
                <div
                  key={hr}
                  title={`${String(hr).padStart(2, "0")}:00 — ${sp} km/h`}
                  className="flex-1 rounded-t bg-emerald-400/55 transition hover:bg-emerald-300"
                  style={{ height: `${Math.max(10, (sp / maxSpeed) * 100)}%` }}
                />
              ))}
            </div>
            <div className="mt-1.5 flex justify-between font-mono text-[9px] text-zinc-600">
              <span>00h</span>
              <span>06h</span>
              <span>12h</span>
              <span>18h</span>
              <span>23h</span>
            </div>
          </div>
        )}

        {/* Stop Departures Checker */}
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5">
          <p className="text-xs font-medium text-zinc-200">Stop departures</p>
          <form onSubmit={loadDepartures} className="mt-2 flex gap-2">
            <input
              value={stopQuery}
              onChange={(e) => setStopQuery(e.target.value)}
              placeholder="Stop name (e.g. Majestic)"
              className="flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-white/25 focus:outline-none"
            />
            <button
              type="submit"
              disabled={depLoading}
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 hover:bg-white"
            >
              <Search className="h-3 w-3" />
              Go
            </button>
          </form>

          {depNote && (
            <p className="mt-2 text-[10px] leading-relaxed text-zinc-500">
              {depNote}
            </p>
          )}

          {departures.length > 0 && (
            <div className="mt-3 divide-y divide-white/[0.05] text-xs">
              {departures.map((d, i) => (
                <div key={`${d.route}-${d.at}-${i}`} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1.5 font-medium text-zinc-100">
                      <Bus className="h-3 w-3 text-blue-400" />
                      {d.route}
                    </span>
                    <p className="truncate text-[10px] text-zinc-500">
                      {d.towards ?? "—"}
                    </p>
                  </div>
                  <span className="rw-tabular shrink-0 font-mono text-[11px] text-zinc-200">
                    {d.at}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active Traffic Alerts */}
        {alertTexts.length > 0 && (
          <div className="space-y-2 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5">
            <p className="text-xs font-medium text-zinc-200">
              Active traffic advisories ({alertTexts.length})
            </p>
            {alertTexts.map((a, i) => (
              <div key={i} className="border-t border-white/[0.05] pt-2 text-[11px] text-zinc-400 first:border-0 first:pt-0">
                {a.place && (
                  <strong className="text-amber-300">{a.place}: </strong>
                )}
                {a.text}
              </div>
            ))}
          </div>
        )}

        {/* Discovered additional live networks */}
        {otherLiveSystems.length > 0 && (
          <div className="border-t border-white/[0.07] pt-3 text-[11px] text-zinc-500">
            <span className="font-mono text-[10px] uppercase">
              +{otherLiveSystems.length} more live feeds discovered:
            </span>
            <p className="mt-1 leading-relaxed text-zinc-400">
              {otherLiveSystems.map((s) => s.id).join(" · ")}
            </p>
          </div>
        )}
      </aside>

      {/* Pure Full-Bleed Map */}
      <div className="relative h-full min-w-0 flex-1">
        <SmartMap
          center={city?.center ?? { lat: 12.9716, lon: 77.5946 }}
          zoom={city?.defaultZoom ?? 12}
          liveVehicles={vehicles}
          showTraffic={false}
          paddingLeft={0}
          className="h-full w-full"
        />

        <div className="rw-glass-float absolute top-4 right-4 z-20 flex items-center divide-x divide-white/[0.09] overflow-hidden rounded-full text-xs">
          {city?.capabilities.liveBusPositions ? (
            <>
              <div className="flex items-center gap-2 px-3.5 py-2 text-zinc-200">
                <DataStateBadge
                  state={feedStale ? "STALE" : vehicles.length > 0 ? "LIVE" : "UNAVAILABLE"}
                />
                <span className="rw-tabular font-mono text-[11px]">
                  {matched} · {feedAgeS !== null ? formatAgeSeconds(feedAgeS) : "—"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPolling((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-zinc-200 hover:bg-white/[0.06]"
              >
                {polling ? (
                  <>
                    <Pause className="h-3 w-3 text-emerald-400" /> 15s
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3 text-zinc-400" /> Paused
                  </>
                )}
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2 px-3.5 py-2 text-zinc-300">
              <DataStateBadge state="SCHEDULED" label="Timetable only" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
