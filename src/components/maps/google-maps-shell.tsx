"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  Bike,
  Bookmark,
  Bus,
  Car,
  ChevronRight,
  Compass,
  Footprints,
  Globe2,
  Layers,
  Leaf,
  Loader2,
  LocateFixed,
  Menu,
  Moon,
  Navigation,
  Radar,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  TrainFront,
  Trash2,
  X,
} from "lucide-react";
import { SmartMap } from "@/components/map/smart-map";
import {
  PRIORITY_WEIGHTS,
  rankJourneysByWeights,
} from "@/lib/engines/recommendations";
import type {
  CityCoverageRecord,
  GeoPoint,
  LiveBusVehicle,
  NormalizedJourney,
  PriorityPreset,
  ServiceAlertSummary,
  TransportMode,
} from "@/lib/types/mobility";
import { cn } from "@/lib/utils/cn";
import { formatCurrencyInr, formatDuration } from "@/lib/utils/format";
import { haversineDistanceKm } from "@/lib/utils/polyline";

type TravelFilter = "BEST" | "TRANSIT" | "DRIVE" | "TWO_WHEELER" | "BIKE" | "WALK";

interface PlaceSuggestionItem {
  id: string;
  name: string;
  secondaryText?: string;
  fullText?: string;
  source: "google" | "reclaim" | "openstreetmap";
  lat?: number;
  lon?: number;
}

interface QuotaSnapshot {
  routes: { used: number; limit: number };
  places: { used: number; limit: number };
  geocode: { used: number; limit: number };
}

interface TransitCoverageInfo {
  hasMappedReclaimCity: boolean;
  matchedSystemId: string | null;
  matchedSystemName: string | null;
  liveBusesSupported: boolean;
  googleTransitReturned: boolean;
  notice: string | null;
}

interface SavedTrip {
  id: string;
  from: string;
  to: string;
  fromCoord?: GeoPoint;
  toCoord?: GeoPoint;
}

interface LocalPrefs {
  carMileageKmPerL: number;
  fuelPriceInrPerL: number;
  fuelType: "petrol" | "diesel";
  carOccupancy: number;
  twoWheelerMileageKmPerL: number;
  busOccupancy: number;
  includeAuto: boolean;
  autoBaseInr: number;
  autoPerKmInr: number;
}

const DEFAULT_PREFS: LocalPrefs = {
  carMileageKmPerL: 15,
  fuelPriceInrPerL: 104,
  fuelType: "petrol",
  carOccupancy: 1.5,
  twoWheelerMileageKmPerL: 45,
  busOccupancy: 30,
  includeAuto: false,
  autoBaseInr: 30,
  autoPerKmInr: 15,
};

const PREFS_KEY = "routewise_prefs_v1";
const SAVED_KEY = "routewise_saved_v2";
const THEME_KEY = "routewise_map_theme_v1";

function modeIcon(mode: TransportMode) {
  switch (mode) {
    case "BUS":
    case "ELECTRIC_BUS":
    case "BRT":
      return Bus;
    case "METRO":
    case "SUBURBAN_RAIL":
    case "TRAIN":
    case "MONORAIL":
      return TrainFront;
    case "CAR":
    case "AUTO_RICKSHAW":
      return Car;
    case "BIKE":
    case "TWO_WHEELER":
      return Bike;
    default:
      return Footprints;
  }
}

function isTransitJourney(j: NormalizedJourney) {
  return j.modesUsed.some((m) =>
    ["BUS", "ELECTRIC_BUS", "BRT", "METRO", "SUBURBAN_RAIL", "TRAIN", "MONORAIL"].includes(m)
  );
}

function winnerHint(j: NormalizedJourney): { text: string; cls: string } | null {
  if (j.categoryTags.includes("GREENEST")) {
    return { text: "Lowest CO₂e", cls: "text-emerald-400" };
  }
  if (j.categoryTags.includes("CHEAPEST")) {
    return { text: "Cheapest", cls: "text-amber-300" };
  }
  if (j.categoryTags.includes("FASTEST")) {
    return { text: "Fastest", cls: "text-blue-400" };
  }
  if (j.categoryTags.includes("BEST_BALANCED")) {
    return { text: "Best match", cls: "text-zinc-300" };
  }
  return null;
}

export function GoogleMapsShell({
  cities,
  googleConfigured,
  initialMode = "search",
  initialCitySlug,
}: {
  cities: CityCoverageRecord[];
  googleConfigured: boolean;
  initialMode?: "search" | "directions";
  initialCitySlug?: string;
}) {
  const initialCity = initialCitySlug
    ? cities.find((c) => c.slug === initialCitySlug) ?? cities[0]
    : cities[0];

  // Calm India-centered fallback until device GPS responds
  const [mapCenter, setMapCenter] = useState<GeoPoint>(
    initialCity?.center ?? { lat: 20.5937, lon: 78.9629 }
  );
  const [mapZoom, setMapZoom] = useState(initialCitySlug ? (initialCity?.defaultZoom ?? 12) : 12);
  const [recenterNonce, setRecenterNonce] = useState(0);

  // Authentic Google Maps UI states — start CLEAN with zero open drawers!
  const [mode, setMode] = useState<"search" | "directions">(initialMode);
  const [menuOpen, setMenuOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const [mapTheme, setMapTheme] = useState<"dark" | "light">("dark");
  const hasGoogleJs = Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY);
  const [preferGoogleMap, setPreferGoogleMap] = useState(hasGoogleJs);
  const [mapEngineMessage, setMapEngineMessage] = useState<string | null>(null);
  // CRITICAL: Traffic & Live Buses are OFF by default so route colors NEVER collide!
  const [showTraffic, setShowTraffic] = useState(false);
  const [showLiveBuses, setShowLiveBuses] = useState(false);

  // Search & Directions state
  const [searchQuery, setSearchQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [fromCoord, setFromCoord] = useState<GeoPoint | undefined>(undefined);
  const [toCoord, setToCoord] = useState<GeoPoint | undefined>(undefined);
  const [activeField, setActiveField] = useState<"search" | "from" | "to" | null>(null);
  const [suggestions, setSuggestions] = useState<PlaceSuggestionItem[]>([]);
  const [locationSearchStatus, setLocationSearchStatus] = useState<string | null>(null);
  const sessionTokenRef = useRef<string>(
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `rw-${Date.now()}`
  );

  // Device GPS state
  const [userLocation, setUserLocation] = useState<
    (GeoPoint & { accuracyM?: number }) | null
  >(null);
  const [locating, setLocating] = useState(false);
  const [detectedCity, setDetectedCity] = useState<CityCoverageRecord | null>(
    initialCitySlug ? initialCity ?? null : null
  );

  // Route engine state
  const [travelFilter, setTravelFilter] = useState<TravelFilter>("BEST");
  const [priority, setPriority] = useState<PriorityPreset>("BALANCED");
  const [weights, setWeights] = useState(PRIORITY_WEIGHTS.BALANCED);
  const [departureTime, setDepartureTime] = useState("09:00");
  const [maxWalkMin, setMaxWalkMin] = useState(25);
  const [maxTransfers, setMaxTransfers] = useState(3);
  const [prefs, setPrefs] = useState<LocalPrefs>(DEFAULT_PREFS);
  const [savedTrips, setSavedTrips] = useState<SavedTrip[]>([]);
  const [quota, setQuota] = useState<QuotaSnapshot | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rawJourneys, setRawJourneys] = useState<NormalizedJourney[]>([]);
  const [originPin, setOriginPin] = useState<GeoPoint | null>(null);
  const [destPin, setDestPin] = useState<GeoPoint | null>(null);
  const [alerts, setAlerts] = useState<ServiceAlertSummary[]>([]);
  const [coverage, setCoverage] = useState<TransitCoverageInfo | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  // Live buses overlay (only active when toggled ON in Layers!)
  const [liveVehicles, setLiveVehicles] = useState<LiveBusVehicle[]>([]);
  const [liveMeta, setLiveMeta] = useState<{ stale: boolean; count: number } | null>(null);

  const isLight = mapTheme === "light";

  // Load saved prefs / theme
  useEffect(() => {
    try {
      const p = localStorage.getItem(PREFS_KEY);
      if (p) setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(p) });
      const s = localStorage.getItem(SAVED_KEY);
      if (s) setSavedTrips(JSON.parse(s));
      const t = localStorage.getItem(THEME_KEY);
      if (t === "light" || t === "dark") setMapTheme(t);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = (next: "dark" | "light") => {
    setMapTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // ignore
    }
  };

  const updatePref = <K extends keyof LocalPrefs>(key: K, value: LocalPrefs[K]) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: value };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const detectNearestCity = useCallback(
    (lat: number, lon: number): CityCoverageRecord | null => {
      let best: CityCoverageRecord | null = null;
      let minKm = Infinity;
      for (const c of cities) {
        const d = haversineDistanceKm({ lat, lon }, c.center);
        if (d < minKm) {
          minKm = d;
          best = c;
        }
      }
      return minKm < 80 ? best : null;
    },
    [cities]
  );

  // Real-time Device GPS locate (auto-runs once silently on load!)
  const locateDevice = useCallback(
    (opts?: { silent?: boolean; fillOrigin?: boolean; zoomIn?: boolean }) => {
      if (typeof navigator === "undefined" || !navigator.geolocation) return;
      if (!opts?.silent) setLocating(true);

      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const accuracyM = pos.coords.accuracy;
          setUserLocation({ lat, lon, accuracyM });
          setMapCenter({ lat, lon });
          if (opts?.zoomIn !== false) setMapZoom(14);
          setRecenterNonce((n) => n + 1);

          const near = detectNearestCity(lat, lon);
          if (near) setDetectedCity(near);

          // Reverse-geocode silently once (24h server-cached!)
          let label = "Your location";
          try {
            const res = await fetch(`/api/geocode?lat=${lat}&lon=${lon}`);
            const json = await res.json();
            if (json?.address) label = json.address;
          } catch {
            // keep generic label
          }

          if (opts?.fillOrigin || (!from && !fromCoord)) {
            const o: GeoPoint = { lat, lon, name: label };
            setFrom(label);
            setFromCoord(o);
          }
          setLocating(false);
        },
        () => {
          setLocating(false);
        },
        { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 }
      );
    },
    [detectNearestCity, from, fromCoord]
  );

  // AUTO-DETECT DEVICE LOCATION ON START (exact Google Maps behavior!)
  const didAutoLocate = useRef(false);
  useEffect(() => {
    if (didAutoLocate.current) return;
    didAutoLocate.current = true;
    locateDevice({ silent: true, fillOrigin: true, zoomIn: !initialCitySlug });
  }, [locateDevice, initialCitySlug]);

  // Rank & filter
  const rankedJourneys = useMemo(
    () => rankJourneysByWeights(rawJourneys, weights),
    [rawJourneys, weights]
  );

  const visibleJourneys = useMemo(() => {
    if (travelFilter === "BEST") return rankedJourneys;
    if (travelFilter === "TRANSIT") return rankedJourneys.filter(isTransitJourney);
    if (travelFilter === "DRIVE") {
      return rankedJourneys.filter((j) =>
        j.modesUsed.some((m) => m === "CAR" || m === "AUTO_RICKSHAW")
      );
    }
    return rankedJourneys.filter((j) => j.modesUsed.includes(travelFilter));
  }, [rankedJourneys, travelFilter]);

  useEffect(() => {
    if (visibleJourneys.length > 0 && !visibleJourneys.some((j) => j.id === selectedId)) {
      setSelectedId(visibleJourneys[0].id);
    }
  }, [visibleJourneys, selectedId]);

  const detailJourney = detailId
    ? rankedJourneys.find((j) => j.id === detailId) ?? null
    : null;

  const executeSearch = useCallback(
    async (opts?: {
      from?: string;
      to?: string;
      fromCoord?: GeoPoint;
      toCoord?: GeoPoint;
    }) => {
      const oText = (opts?.from ?? from).trim();
      const dText = (opts?.to ?? to).trim();
      if (!oText || !dText) return;

      setLoading(true);
      setError(null);
      setActiveField(null);
      setDetailId(null);
      setShowPrefs(false);

      try {
        const res = await fetch("/api/plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            from: oText,
            to: dText,
            fromCoord: opts?.fromCoord ?? fromCoord,
            toCoord: opts?.toCoord ?? toCoord,
            time: departureTime,
            maxWalkMin,
            maxTransfers,
            includeAuto: prefs.includeAuto,
            autoBaseInr: prefs.autoBaseInr,
            autoPerKmInr: prefs.autoPerKmInr,
            weights,
            privateVehicle: {
              carMileageKmPerL: prefs.carMileageKmPerL,
              fuelPriceInrPerL: prefs.fuelPriceInrPerL,
              fuelType: prefs.fuelType,
              carOccupancy: prefs.carOccupancy,
              twoWheelerMileageKmPerL: prefs.twoWheelerMileageKmPerL,
            },
            busAssumptions: { occupancy: prefs.busOccupancy },
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || "Unable to compute routes.");
        }
        setRawJourneys(data.journeys ?? []);
        setOriginPin(data.origin ?? null);
        setDestPin(data.destination ?? null);
        setAlerts(data.alerts ?? []);
        setCoverage(data.transitCoverage ?? null);
        if (data.origin) setMapCenter(data.origin);
        if (data.journeys?.[0]?.id) setSelectedId(data.journeys[0].id);

        if (!data.transitCoverage?.liveBusesSupported) {
          setShowLiveBuses(false);
          setLiveVehicles([]);
        }

        fetch("/api/quota")
          .then((r) => r.json())
          .then((q) => {
            if (q?.quota) setQuota(q.quota);
          })
          .catch(() => {});
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to plan route.");
      } finally {
        setLoading(false);
      }
    },
    [from, to, fromCoord, toCoord, departureTime, maxWalkMin, maxTransfers, prefs, weights]
  );

  // Debounced Google Places autocomplete with OpenStreetMap fallback.
  useEffect(() => {
    const q =
      activeField === "search"
        ? searchQuery
        : activeField === "from"
        ? from
        : activeField === "to"
        ? to
        : "";
    if (!activeField || q.trim().length < 3) {
      setSuggestions([]);
      setLocationSearchStatus(null);
      return;
    }
    const controller = new AbortController();
    setSuggestions([]);
    setLocationSearchStatus("Searching locations…");
    const timer = setTimeout(async () => {
      try {
        const sp = new URLSearchParams({
          q: q.trim(),
          sessionToken: sessionTokenRef.current,
          lat: String(mapCenter.lat),
          lon: String(mapCenter.lon),
        });
        const sys = coverage?.matchedSystemId ?? detectedCity?.reclaimSystemId;
        if (sys) sp.set("system", sys);
        const res = await fetch(`/api/places/autocomplete?${sp.toString()}`, {
          signal: controller.signal,
        });
        const json = await res.json();
        if (!res.ok || !json?.ok) {
          throw new Error(json?.error || "Location search is temporarily unavailable.");
        }
        const results = (json.suggestions ?? []) as PlaceSuggestionItem[];
        setSuggestions(results);
        setLocationSearchStatus(
          results.length > 0 ? null : "No matches. Try adding a city or nearby landmark."
        );
      } catch (err) {
        if (controller.signal.aborted) return;
        setSuggestions([]);
        setLocationSearchStatus(
          err instanceof Error
            ? err.message
            : "Location search is temporarily unavailable."
        );
      }
    }, 340);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeField, searchQuery, from, to, mapCenter.lat, mapCenter.lon, coverage?.matchedSystemId, detectedCity?.reclaimSystemId]);

  // Live bus overlay (only when explicitly toggled ON in Layers!)
  useEffect(() => {
    const sysId = coverage?.matchedSystemId ?? detectedCity?.reclaimSystemId;
    const supported = coverage
      ? coverage.liveBusesSupported
      : Boolean(detectedCity?.capabilities.liveBusPositions);
    if (!showLiveBuses || !sysId || !supported) {
      setLiveVehicles([]);
      setLiveMeta(null);
      return;
    }
    let cancelled = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const c = originPin ?? mapCenter;
        const res = await fetch(
          `/api/transit/buses?system=${encodeURIComponent(sysId)}&lat=${c.lat}&lon=${c.lon}&radius_m=5000&limit=50`
        );
        const data = await res.json();
        if (!cancelled && data.ok) {
          setLiveVehicles(data.vehicles ?? []);
          setLiveMeta({
            stale: Boolean(data.feedIsStale),
            count: (data.vehicles ?? []).length,
          });
        }
      } catch {
        // silent
      }
    };
    void load();
    const t = setInterval(load, 15000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [showLiveBuses, coverage, detectedCity, originPin, mapCenter]);

  const handleSelectSuggestion = async (item: PlaceSuggestionItem) => {
    const field = activeField;
    setActiveField(null);
    setSuggestions([]);
    setLocationSearchStatus(null);
    const label = item.fullText || item.name;
    let coord: GeoPoint | undefined =
      typeof item.lat === "number" && typeof item.lon === "number"
        ? { lat: item.lat, lon: item.lon, name: label }
        : undefined;

    if (item.source === "google") {
      try {
        const res = await fetch(
          `/api/places/details?placeId=${encodeURIComponent(item.id)}&sessionToken=${encodeURIComponent(sessionTokenRef.current)}`
        );
        const json = await res.json();
        if (json?.place) {
          coord = { lat: json.place.lat, lon: json.place.lon, name: json.place.name || label };
        }
      } catch {
        // fallback text
      } finally {
        sessionTokenRef.current =
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `rw-${Date.now()}`;
      }
    }

    if (field === "search") {
      // Exact Google Maps behavior: selecting a place sets destination, centers map, opens Directions!
      setSearchQuery(item.name);
      setTo(label);
      setToCoord(coord);
      if (coord) {
        setDestPin(coord);
        setMapCenter(coord);
        setMapZoom(14);
      }
      setMode("directions");
      if (from.trim() && (fromCoord || userLocation)) {
        const fCoord = fromCoord ?? (userLocation ? { lat: userLocation.lat, lon: userLocation.lon, name: from } : undefined);
        void executeSearch({ from, to: label, fromCoord: fCoord, toCoord: coord });
      }
      return;
    }

    if (field === "from") {
      setFrom(label);
      setFromCoord(coord);
      if (coord) setOriginPin(coord);
    } else if (field === "to") {
      setTo(label);
      setToCoord(coord);
      if (coord) setDestPin(coord);
    }

    const nextFrom = field === "from" ? label : from;
    const nextTo = field === "to" ? label : to;
    const nextFromC = field === "from" ? coord : fromCoord;
    const nextToC = field === "to" ? coord : toCoord;
    if (nextFrom.trim() && nextTo.trim() && (nextFromC || nextToC)) {
      void executeSearch({ from: nextFrom, to: nextTo, fromCoord: nextFromC, toCoord: nextToC });
    }
  };

  const handleSaveTrip = () => {
    if (!from.trim() || !to.trim()) return;
    const entry: SavedTrip = {
      id: `${from}-${to}`,
      from: from.trim(),
      to: to.trim(),
      fromCoord,
      toCoord,
    };
    const next = [entry, ...savedTrips.filter((x) => x.id !== entry.id)].slice(0, 6);
    setSavedTrips(next);
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const closeDirections = () => {
    setMode("search");
    setRawJourneys([]);
    setDetailId(null);
    setOriginPin(null);
    setDestPin(null);
    setCoverage(null);
    setSearchQuery("");
  };

  const liveBusAvailable = coverage
    ? coverage.liveBusesSupported
    : Boolean(detectedCity?.capabilities.liveBusPositions);

  const surface = isLight
    ? "bg-white text-[#202124] border-[#dadce0] shadow-[0_2px_12px_rgba(60,64,67,0.22)]"
    : "bg-[#202124] text-[#e8eaed] border-white/10 shadow-[0_6px_24px_rgba(0,0,0,0.45)]";

  const mutedText = isLight ? "text-[#5f6368]" : "text-[#9aa0a6]";
  const hairline = isLight ? "border-[#e8eaed]" : "border-white/[0.08]";

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#1d2229]">
      {/* 1. PURE 100vw x 100vh FULL-BLEED MAP — ZERO clutter underneath */}
      <SmartMap
        center={mapCenter}
        zoom={mapZoom}
        journeys={mode === "directions" ? visibleJourneys : []}
        selectedJourneyId={selectedId}
        origin={mode === "directions" ? originPin : null}
        destination={mode === "directions" ? destPin : destPin}
        userLocation={userLocation}
        liveVehicles={showLiveBuses ? liveVehicles : []}
        showTraffic={showTraffic}
        mapTheme={mapTheme}
        preferGoogle={preferGoogleMap}
        onGoogleFallback={(reason) => {
          setMapEngineMessage(reason);
          setPreferGoogleMap(false);
        }}
        paddingLeft={mode === "directions" ? 408 : 0}
        recenterNonce={recenterNonce}
        className="h-full w-full"
      />

      {/* 2. EXACT GOOGLE MAPS FLOATING SEARCH PILL (on startup!) */}
      {mode === "search" && (
        <div className="pointer-events-none fixed top-3 left-3 right-3 z-30 flex items-start sm:right-auto sm:w-[392px]">
          <div className={cn("pointer-events-auto relative w-full rounded-3xl border transition", surface)}>
            <div className="flex h-12 items-center gap-1 px-2">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Open menu"
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition",
                  isLight ? "hover:bg-[#f1f3f4]" : "hover:bg-white/10"
                )}
              >
                <Menu className="h-5 w-5" />
              </button>

              <input
                value={searchQuery}
                onFocus={() => setActiveField("search")}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setActiveField(null);
                }}
                placeholder="Search RouteWise"
                aria-label="Search any place"
                className="min-w-0 flex-1 bg-transparent px-1.5 text-[15px] placeholder:opacity-60 focus:outline-none"
              />

              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSuggestions([]);
                  }}
                  aria-label="Clear search"
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full",
                    isLight ? "hover:bg-[#f1f3f4]" : "hover:bg-white/10"
                  )}
                >
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <Search className={cn("mr-1 h-4 w-4 shrink-0", mutedText)} />
              )}

              <span className={cn("mx-0.5 h-5 w-px", isLight ? "bg-[#dadce0]" : "bg-white/15")} />

              <button
                type="button"
                onClick={() => {
                  setMode("directions");
                  setActiveField(from ? "to" : "from");
                }}
                title="Directions"
                aria-label="Open directions"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#4285F4] transition hover:bg-[#4285F4]/15"
              >
                <Compass className="h-5 w-5" />
              </button>
            </div>

            {/* Clean Search Autocomplete Dropdown */}
            <AnimatePresence>
              {activeField === "search" &&
                (suggestions.length > 0 || locationSearchStatus) && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className={cn("overflow-hidden rounded-b-3xl border-t py-1", hairline)}
                >
                  {suggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => void handleSelectSuggestion(s)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition",
                        isLight ? "hover:bg-[#f1f3f4]" : "hover:bg-white/[0.07]"
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{s.name}</span>
                        {s.secondaryText && (
                          <span className={cn("block truncate text-xs", mutedText)}>
                            {s.secondaryText}
                          </span>
                        )}
                      </span>
                      <span className={cn("shrink-0 font-mono text-[9px] uppercase", mutedText)}>
                        {s.source === "google"
                          ? "Places"
                          : s.source === "reclaim"
                          ? "Stop"
                          : "OpenStreetMap"}
                      </span>
                    </button>
                  ))}
                  {locationSearchStatus && (
                    <p className={cn("px-4 py-2 text-xs", mutedText)} role="status">
                      {locationSearchStatus}
                    </p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* 3. EXACT GOOGLE MAPS DIRECTIONS PANEL (slides in cleanly on demand!) */}
      <AnimatePresence>
        {mode === "directions" && (
          <motion.aside
            initial={{ x: -28, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -420, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              "fixed top-0 bottom-0 left-0 z-30 flex w-full flex-col border-r sm:w-[408px]",
              isLight
                ? "border-[#dadce0] bg-white text-[#202124] shadow-[4px_0_24px_rgba(60,64,67,0.18)]"
                : "border-white/[0.08] bg-[#202124] text-[#e8eaed] shadow-[4px_0_32px_rgba(0,0,0,0.5)]"
            )}
          >
            {detailJourney ? (
              /* ROUTE DETAIL TIMELINE VIEW (`← Back`) */
              <div className="flex h-full flex-col">
                <div className={cn("flex items-center justify-between border-b px-4 py-3", hairline)}>
                  <button
                    type="button"
                    onClick={() => setDetailId(null)}
                    className="inline-flex items-center gap-2 text-sm font-medium hover:opacity-80"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    All routes
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleSaveTrip}
                      title="Save trip"
                      className="rounded-full p-2 opacity-70 hover:opacity-100"
                    >
                      <Bookmark className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={closeDirections}
                      title="Close directions"
                      className="rounded-full p-2 opacity-70 hover:opacity-100"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="rw-scroll flex-1 overflow-y-auto px-5 py-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <h1 className="rw-tabular text-3xl font-semibold tracking-tight">
                      {formatDuration(detailJourney.totalDurationMin)}
                    </h1>
                    <span className={cn("rw-tabular font-mono text-sm font-medium", isLight ? "text-[#b06000]" : "text-[#fdd663]")}>
                      {detailJourney.fare.perPassenger !== null
                        ? formatCurrencyInr(detailJourney.fare.perPassenger)
                        : "Fare unavailable"}
                    </span>
                  </div>

                  <p className={cn("mt-1 text-xs", mutedText)}>
                    {detailJourney.departureTime && detailJourney.arrivalTime
                      ? `${detailJourney.departureTime} – ${detailJourney.arrivalTime} · `
                      : ""}
                    {detailJourney.totalDistanceKm !== null
                      ? `${detailJourney.totalDistanceKm} km · `
                      : ""}
                    <span className={isLight ? "text-[#137333]" : "text-[#81c995]"}>
                      {detailJourney.emissions.kgCo2ePerPassenger !== null
                        ? `${detailJourney.emissions.kgCo2ePerPassenger.toFixed(2)} kg CO₂e/pax`
                        : "CO₂e n/a"}
                    </span>
                  </p>

                  {detailJourney.explanation && (
                    <p
                      className={cn(
                        "mt-4 rounded-xl px-3.5 py-2.5 text-xs leading-relaxed",
                        isLight ? "bg-[#f1f3f4] text-[#3c4043]" : "bg-white/[0.06] text-[#dadce0]"
                      )}
                    >
                      {detailJourney.explanation}
                    </p>
                  )}

                  {/* Step-by-step vertical timeline */}
                  <div className="mt-6">
                    {detailJourney.legs.map((leg, i) => {
                      const Icon = modeIcon(leg.mode);
                      const isLast = i === detailJourney.legs.length - 1;
                      return (
                        <div key={leg.index} className="relative flex gap-3.5 pb-6">
                          {!isLast && (
                            <span
                              className={cn(
                                "absolute top-7 bottom-0 left-[11px] w-[2px]",
                                leg.mode === "WALK"
                                  ? "border-l-2 border-dotted border-[#80868b]"
                                  : "bg-[#4285F4]"
                              )}
                            />
                          )}
                          <span
                            className={cn(
                              "relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border",
                              isLight
                                ? "border-[#dadce0] bg-white text-[#3c4043]"
                                : "border-white/15 bg-[#292a2d] text-[#e8eaed]"
                            )}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0 flex-1 pt-0.5">
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="text-sm font-medium">
                                {leg.lineNumber
                                  ? leg.lineNumber
                                  : leg.mode === "WALK"
                                  ? `Walk${leg.distanceM ? ` · ${leg.distanceM} m` : ""}`
                                  : leg.mode.replace("_", " ")}
                              </p>
                              <span className={cn("rw-tabular shrink-0 font-mono text-[11px]", mutedText)}>
                                {leg.durationMin} min
                              </span>
                            </div>
                            <p className={cn("mt-0.5 text-xs", mutedText)}>
                              {leg.fromName} → {leg.toName}
                            </p>
                            {(leg.towards || leg.departureTime || leg.stopsCount) && (
                              <p className={cn("mt-1 font-mono text-[10px]", mutedText)}>
                                {leg.towards ? `Towards ${leg.towards}` : ""}
                                {leg.departureTime ? ` · ${leg.departureTime}` : ""}
                                {leg.stopsCount ? ` · ${leg.stopsCount} stops` : ""}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {alerts.length > 0 && (
                    <div className={cn("mt-2 space-y-1.5 border-t pt-4", hairline)}>
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#fbbc04]">
                        <AlertTriangle className="h-3.5 w-3.5" /> Traffic advisories
                      </p>
                      {alerts.slice(0, 2).map((a, i) => (
                        <p key={i} className={cn("text-[11px] leading-relaxed", mutedText)}>
                          {a.title}
                        </p>
                      ))}
                    </div>
                  )}

                  <div className={cn("mt-5 space-y-1.5 border-t pt-4 text-[11px]", hairline, mutedText)}>
                    <p><strong>Fare source:</strong> {detailJourney.fare.source}</p>
                    <p><strong>Emissions:</strong> {detailJourney.emissions.factorSummary}</p>
                    <p><strong>Routing:</strong> {detailJourney.provenance.provider} ({detailJourney.provenance.state})</p>
                  </div>

                  <Link
                    href="/impact"
                    className={cn(
                      "mt-5 flex items-center justify-center gap-2 rounded-full border py-2.5 text-xs font-medium transition",
                      isLight
                        ? "border-[#dadce0] hover:bg-[#f1f3f4]"
                        : "border-white/15 hover:bg-white/[0.06]"
                    )}
                  >
                    <Leaf className="h-3.5 w-3.5 text-[#34a853]" />
                    Compare Bus vs. Cars Impact
                  </Link>
                </div>
              </div>
            ) : (
              /* DIRECTIONS LIST VIEW */
              <div className="flex h-full flex-col">
                {/* Travel Mode Icon Bar (exact Google Maps order!) */}
                <div className={cn("flex items-center justify-between border-b px-2 pt-2", hairline)}>
                  <button
                    type="button"
                    onClick={() => setMenuOpen(true)}
                    aria-label="Open menu"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full opacity-75 hover:opacity-100"
                  >
                    <Menu className="h-4 w-4" />
                  </button>

                  {(
                    [
                      { id: "BEST", label: "Best", icon: Sparkles },
                      { id: "TRANSIT", label: "Transit", icon: TrainFront },
                      { id: "DRIVE", label: "Drive", icon: Car },
                      { id: "TWO_WHEELER", label: "2W", icon: Bike },
                      { id: "BIKE", label: "Cycle", icon: Bike },
                      { id: "WALK", label: "Walk", icon: Footprints },
                    ] as const
                  ).map((t) => {
                    const Icon = t.icon;
                    const active = travelFilter === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTravelFilter(t.id)}
                        title={t.label}
                        className={cn(
                          "relative flex h-10 w-10 items-center justify-center rounded-full transition",
                          active
                            ? "bg-[#4285F4]/18 text-[#4285F4]"
                            : isLight
                            ? "text-[#5f6368] hover:bg-[#f1f3f4]"
                            : "text-[#9aa0a6] hover:bg-white/[0.08]"
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={closeDirections}
                    aria-label="Close directions"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full opacity-75 hover:opacity-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Origin / Destination inputs */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void executeSearch();
                  }}
                  className={cn("border-b px-4 pt-3.5 pb-3", hairline)}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex flex-col items-center gap-1 py-2.5" aria-hidden="true">
                      <span className="h-2.5 w-2.5 rounded-full border-2 border-[#4285F4]" />
                      <span className={cn("h-6 border-l border-dotted", isLight ? "border-[#9aa0a6]" : "border-[#5f6368]")} />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#EA4335]" />
                    </div>

                    <div className="relative flex-1 space-y-2">
                      <input
                        value={from}
                        onFocus={() => setActiveField("from")}
                        onChange={(e) => {
                          setFrom(e.target.value);
                          setFromCoord(undefined);
                        }}
                        placeholder="Your location or starting point"
                        className={cn(
                          "w-full rounded-xl border px-3 py-2.5 text-sm focus:border-[#4285F4] focus:outline-none",
                          isLight
                            ? "border-[#dadce0] bg-white text-[#202124]"
                            : "border-white/15 bg-[#292a2d] text-[#e8eaed]"
                        )}
                      />
                      <input
                        value={to}
                        onFocus={() => setActiveField("to")}
                        onChange={(e) => {
                          setTo(e.target.value);
                          setToCoord(undefined);
                        }}
                        placeholder="Choose destination"
                        className={cn(
                          "w-full rounded-xl border px-3 py-2.5 text-sm focus:border-[#4285F4] focus:outline-none",
                          isLight
                            ? "border-[#dadce0] bg-white text-[#202124]"
                            : "border-white/15 bg-[#292a2d] text-[#e8eaed]"
                        )}
                      />

                      <AnimatePresence>
                        {(activeField === "from" || activeField === "to") &&
                          (suggestions.length > 0 ||
                            activeField === "from" ||
                            locationSearchStatus) && (
                            <motion.div
                              initial={{ opacity: 0, y: -4 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -4 }}
                              className={cn(
                                "absolute right-0 left-0 z-50 mt-1 overflow-hidden rounded-xl border shadow-2xl",
                                isLight
                                  ? "border-[#dadce0] bg-white"
                                  : "border-white/12 bg-[#292a2d]"
                              )}
                            >
                              {activeField === "from" && (
                                <button
                                  type="button"
                                  onClick={() => locateDevice({ fillOrigin: true, zoomIn: true })}
                                  className="flex w-full items-center gap-2.5 border-b border-white/[0.06] px-3 py-2.5 text-left text-xs font-medium text-[#4285F4] hover:bg-[#4285F4]/10"
                                >
                                  <LocateFixed className="h-3.5 w-3.5" />
                                  {locating ? "Finding GPS…" : "Your location"}
                                </button>
                              )}
                              {suggestions.map((s) => (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => void handleSelectSuggestion(s)}
                                  className={cn(
                                    "flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs",
                                    isLight ? "hover:bg-[#f1f3f4]" : "hover:bg-white/[0.08]"
                                  )}
                                >
                                  <span className="min-w-0">
                                    <span className="block truncate font-medium">{s.name}</span>
                                    {s.secondaryText && (
                                      <span className={cn("block truncate text-[10px]", mutedText)}>
                                        {s.secondaryText}
                                      </span>
                                    )}
                                  </span>
                                </button>
                              ))}
                              {locationSearchStatus && (
                                <p className={cn("px-3 py-2 text-[11px]", mutedText)} role="status">
                                  {locationSearchStatus}
                                </p>
                              )}
                            </motion.div>
                          )}
                      </AnimatePresence>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setFrom(to);
                        setTo(from);
                        setFromCoord(toCoord);
                        setToCoord(fromCoord);
                      }}
                      title="Swap starting point and destination"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full opacity-70 hover:bg-white/10 hover:opacity-100"
                    >
                      <ArrowUpDown className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Subtle priority strip + Go */}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {(["BALANCED", "FASTEST", "CHEAPEST", "GREENEST"] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => {
                            setPriority(p);
                            setWeights(PRIORITY_WEIGHTS[p]);
                          }}
                          className={cn(
                            "rounded-full px-2.5 py-1 text-[11px] font-medium transition",
                            priority === p
                              ? "bg-[#4285F4]/20 text-[#4285F4]"
                              : cn(mutedText, "hover:opacity-100")
                          )}
                        >
                          {p === "BALANCED" ? "Best" : p.charAt(0) + p.slice(1).toLowerCase()}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setShowPrefs((v) => !v)}
                        title="Fuel, CO₂e & billing options"
                        className="rounded-full p-1.5 opacity-70 hover:bg-white/10 hover:opacity-100"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="submit"
                        disabled={loading || !from.trim() || !to.trim()}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#4285F4] text-white transition hover:bg-[#1a73e8] disabled:opacity-40"
                        aria-label="Get directions"
                      >
                        {loading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Search className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </form>

                {/* Options Drawer */}
                <AnimatePresence initial={false}>
                  {showPrefs && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className={cn("overflow-hidden border-b", hairline, isLight ? "bg-[#f8f9fa]" : "bg-[#1a1b1e]")}
                    >
                      <div className="space-y-3 p-4 text-xs">
                        <div className="grid grid-cols-3 gap-2">
                          <label className="space-y-1">
                            <span className={cn("block text-[10px]", mutedText)}>Depart</span>
                            <input
                              type="time"
                              value={departureTime}
                              onChange={(e) => setDepartureTime(e.target.value)}
                              className="rw-tabular w-full rounded-lg border border-white/10 bg-black/20 px-2 py-1 font-mono"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className={cn("block text-[10px]", mutedText)}>Max walk</span>
                            <input
                              type="number"
                              value={maxWalkMin}
                              onChange={(e) => setMaxWalkMin(Number(e.target.value) || 20)}
                              className="rw-tabular w-full rounded-lg border border-white/10 bg-black/20 px-2 py-1 font-mono"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className={cn("block text-[10px]", mutedText)}>Transfers</span>
                            <input
                              type="number"
                              value={maxTransfers}
                              onChange={(e) => setMaxTransfers(Number(e.target.value) || 2)}
                              className="rw-tabular w-full rounded-lg border border-white/10 bg-black/20 px-2 py-1 font-mono"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <label className="space-y-1">
                            <span className={cn("block text-[10px]", mutedText)}>Fuel ₹/L</span>
                            <input
                              type="number"
                              value={prefs.fuelPriceInrPerL}
                              onChange={(e) => updatePref("fuelPriceInrPerL", Number(e.target.value) || 100)}
                              className="rw-tabular w-full rounded-lg border border-white/10 bg-black/20 px-2 py-1 font-mono"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className={cn("block text-[10px]", mutedText)}>Car km/L</span>
                            <input
                              type="number"
                              value={prefs.carMileageKmPerL}
                              onChange={(e) => updatePref("carMileageKmPerL", Number(e.target.value) || 15)}
                              className="rw-tabular w-full rounded-lg border border-white/10 bg-black/20 px-2 py-1 font-mono"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className={cn("block text-[10px]", mutedText)}>Bus pax</span>
                            <input
                              type="number"
                              value={prefs.busOccupancy}
                              onChange={(e) => updatePref("busOccupancy", Number(e.target.value) || 30)}
                              className="rw-tabular w-full rounded-lg border border-white/10 bg-black/20 px-2 py-1 font-mono"
                            />
                          </label>
                        </div>

                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={prefs.includeAuto}
                            onChange={(e) => updatePref("includeAuto", e.target.checked)}
                            className="accent-[#4285F4]"
                          />
                          Include auto-rickshaw estimate
                        </label>

                        <div className="flex items-center justify-between rounded-lg bg-[#34a853]/12 px-2.5 py-2 text-[10px] text-[#81c995]">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            {googleConfigured ? "Quota shield active" : "Open data mode"}
                          </span>
                          {quota && (
                            <span className="rw-tabular font-mono">
                              R {quota.routes.used}/{quota.routes.limit} · P {quota.places.used}/{quota.places.limit}
                            </span>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Scrollable Route Results */}
                <div className="rw-scroll flex-1 overflow-y-auto">
                  {error && (
                    <div className="m-4 rounded-xl bg-amber-500/12 p-3 text-xs text-amber-300">
                      {error}
                    </div>
                  )}

                  {coverage?.notice && (
                    <div className={cn("mx-4 mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-[11px]", isLight ? "bg-[#f1f3f4] text-[#5f6368]" : "bg-white/[0.05] text-[#9aa0a6]")}>
                      <Globe2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        {coverage.notice}{" "}
                        <Link href="/cities" className="text-[#4285F4] underline">
                          Coverage
                        </Link>
                      </span>
                    </div>
                  )}

                  {loading && (
                    <div className="space-y-4 px-5 py-6">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="space-y-2">
                          <div className="h-4 w-32 animate-pulse rounded bg-white/10" />
                          <div className="h-3 w-48 animate-pulse rounded bg-white/5" />
                        </div>
                      ))}
                    </div>
                  )}

                  {!loading && rawJourneys.length === 0 && !error && (
                    <div className={cn("px-5 py-6 text-xs leading-relaxed", mutedText)}>
                      Enter any starting point and destination worldwide. Road,
                      traffic &amp; carbon comparisons work everywhere; public
                      transit activates automatically in mapped cities.
                      {savedTrips.length > 0 && (
                        <div className={cn("mt-5 border-t pt-4", hairline)}>
                          <p className="mb-2 font-mono text-[10px] uppercase">Saved</p>
                          {savedTrips.map((s) => (
                            <div key={s.id} className="flex items-center justify-between py-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setFrom(s.from);
                                  setTo(s.to);
                                  setFromCoord(s.fromCoord);
                                  setToCoord(s.toCoord);
                                  void executeSearch({ from: s.from, to: s.to, fromCoord: s.fromCoord, toCoord: s.toCoord });
                                }}
                                className="truncate text-left hover:text-[#4285F4]"
                              >
                                {s.from} → {s.to}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const next = savedTrips.filter((x) => x.id !== s.id);
                                  setSavedTrips(next);
                                  try {
                                    localStorage.setItem(SAVED_KEY, JSON.stringify(next));
                                  } catch {
                                    // ignore
                                  }
                                }}
                                className="p-1 opacity-60 hover:opacity-100"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {!loading && visibleJourneys.length > 0 && (
                    <div className={cn("divide-y", isLight ? "divide-[#e8eaed]" : "divide-white/[0.07]")}>
                      {visibleJourneys.map((j) => {
                        const active = j.id === selectedId;
                        const hint = winnerHint(j);
                        const rideLegs = j.legs.filter(
                          (l, idx, arr) => l.mode !== "WALK" || arr.length === 1
                        );
                        return (
                          <button
                            key={j.id}
                            type="button"
                            onClick={() => {
                              setSelectedId(j.id);
                              setDetailId(j.id);
                            }}
                            onMouseEnter={() => setSelectedId(j.id)}
                            className={cn(
                              "flex w-full items-start gap-3.5 px-5 py-4 text-left transition",
                              active
                                ? isLight
                                  ? "bg-[#e8f0fe]/60"
                                  : "bg-[#4285F4]/12"
                                : isLight
                                ? "hover:bg-[#f8f9fa]"
                                : "hover:bg-white/[0.04]"
                            )}
                          >
                            <span
                              className={cn(
                                "mt-1 w-1 self-stretch rounded-full",
                                active ? "bg-[#4285F4]" : isLight ? "bg-[#dadce0]" : "bg-white/15"
                              )}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm font-medium">
                                  {rideLegs.slice(0, 3).map((leg, i) => {
                                    const Icon = modeIcon(leg.mode);
                                    return (
                                      <span key={`${leg.index}-${i}`} className="inline-flex items-center gap-1">
                                        {i > 0 && <ChevronRight className="h-3 w-3 opacity-45" />}
                                        <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />
                                        <span className="truncate">
                                          {leg.lineNumber ||
                                            (leg.mode === "CAR"
                                              ? "Car"
                                              : leg.mode === "TWO_WHEELER"
                                              ? "2-Wheeler"
                                              : leg.mode === "BIKE"
                                              ? "Cycle"
                                              : leg.mode === "AUTO_RICKSHAW"
                                              ? "Auto"
                                              : "Walk")}
                                        </span>
                                      </span>
                                    );
                                  })}
                                </div>
                                <span className="rw-tabular shrink-0 text-[15px] font-semibold">
                                  {formatDuration(j.totalDurationMin)}
                                </span>
                              </div>

                              <p className={cn("rw-tabular mt-1 truncate text-xs", mutedText)}>
                                {j.departureTime && j.arrivalTime
                                  ? `${j.departureTime} – ${j.arrivalTime}`
                                  : j.totalDistanceKm !== null
                                  ? `${j.totalDistanceKm} km`
                                  : j.providerLabel}
                                {j.transfers > 0 ? ` · ${j.transfers} change${j.transfers > 1 ? "s" : ""}` : ""}
                                {j.providerLabel.includes("traffic")
                                  ? ` · ${j.providerLabel.replace("Google Live ", "")}`
                                  : ""}
                              </p>

                              <div className="rw-tabular mt-1.5 flex items-center gap-2 font-mono text-[11px]">
                                <span className={j.fare.perPassenger !== null ? (isLight ? "text-[#b06000]" : "text-[#fdd663]") : mutedText}>
                                  {j.fare.perPassenger !== null
                                    ? formatCurrencyInr(j.fare.perPassenger)
                                    : "Fare n/a"}
                                </span>
                                <span className="opacity-30">·</span>
                                <span className={isLight ? "text-[#137333]" : "text-[#81c995]"}>
                                  {j.emissions.kgCo2ePerPassenger !== null
                                    ? `${j.emissions.kgCo2ePerPassenger.toFixed(2)} kg CO₂e`
                                    : "CO₂e n/a"}
                                </span>
                                {hint && (
                                  <>
                                    <span className="opacity-30">·</span>
                                    <span className={cn("font-sans text-[10px] font-medium", hint.cls)}>
                                      {hint.text}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* 4. SLIDE-OUT GOOGLE MAPS `≡` MENU */}
      <AnimatePresence>
        {menuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMenuOpen(false)}
              className="fixed inset-0 z-50 bg-black/45"
            />
            <motion.aside
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                "fixed top-0 bottom-0 left-0 z-50 flex w-[280px] flex-col border-r p-4",
                isLight
                  ? "border-[#dadce0] bg-white text-[#202124]"
                  : "border-white/10 bg-[#202124] text-[#e8eaed]"
              )}
            >
              <div className={cn("flex items-center justify-between border-b pb-4", hairline)}>
                <span className="text-lg font-semibold tracking-tight">
                  Route<span className="text-[#4285F4]">Wise</span>
                </span>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label="Close menu"
                  className="rounded-full p-1.5 opacity-70 hover:bg-white/10 hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <nav className="mt-3 space-y-1 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setMode("directions");
                  }}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition",
                    isLight ? "hover:bg-[#f1f3f4]" : "hover:bg-white/[0.08]"
                  )}
                >
                  <Compass className="h-4 w-4 text-[#4285F4]" /> Directions
                </button>
                <Link
                  href="/live"
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 transition",
                    isLight ? "hover:bg-[#f1f3f4]" : "hover:bg-white/[0.08]"
                  )}
                >
                  <Radar className="h-4 w-4 text-[#34a853]" /> Live Bus Radar
                </Link>
                <Link
                  href="/impact"
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 transition",
                    isLight ? "hover:bg-[#f1f3f4]" : "hover:bg-white/[0.08]"
                  )}
                >
                  <Leaf className="h-4 w-4 text-[#34a853]" /> Bus vs. Cars Impact
                </Link>
                <Link
                  href="/cities"
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 transition",
                    isLight ? "hover:bg-[#f1f3f4]" : "hover:bg-white/[0.08]"
                  )}
                >
                  <Globe2 className="h-4 w-4 text-[#4285F4]" /> City Coverage
                </Link>
                <Link
                  href="/overview"
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 transition",
                    isLight ? "hover:bg-[#f1f3f4]" : "hover:bg-white/[0.08]"
                  )}
                >
                  <Sparkles className="h-4 w-4 opacity-70" /> Product Overview
                </Link>
              </nav>

              <div className={cn("mt-auto space-y-2 border-t pt-4 text-xs", hairline, mutedText)}>
                <div className="flex items-center justify-between">
                  <span>Map appearance</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => toggleTheme("light")}
                      className={cn("rounded-lg p-1.5", isLight ? "bg-[#e8f0fe] text-[#1a73e8]" : "hover:bg-white/10")}
                      title="Light map"
                    >
                      <Sun className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleTheme("dark")}
                      className={cn("rounded-lg p-1.5", !isLight ? "bg-[#4285F4]/20 text-[#8ab4f8]" : "hover:bg-[#f1f3f4]")}
                      title="Dark map"
                    >
                      <Moon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {detectedCity && (
                  <p className="text-[11px]">
                    Location match: <strong className={isLight ? "text-[#202124]" : "text-white"}>{detectedCity.name}</strong>
                    {detectedCity.capabilities.liveBusPositions ? " · Live buses" : " · Schedule"}
                  </p>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* 5. EXACT GOOGLE MAPS BOTTOM-LEFT `Layers` BUTTON */}
      <div
        className={cn(
          "fixed bottom-6 z-20 transition-all duration-200",
          mode === "directions" ? "hidden sm:block sm:left-[424px]" : "left-4"
        )}
      >
        <AnimatePresence>
          {layersOpen && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              className={cn("mb-2 w-52 rounded-2xl border p-2.5 text-xs", surface)}
            >
              <p className={cn("mb-2 px-1 font-mono text-[10px] uppercase", mutedText)}>
                Map details
              </p>
              <div className="space-y-1">
                {hasGoogleJs && preferGoogleMap && (
                  <button
                    type="button"
                    onClick={() => setShowTraffic((v) => !v)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-xl px-2.5 py-2 transition",
                      showTraffic
                        ? "bg-[#4285F4]/18 text-[#4285F4]"
                        : isLight
                        ? "hover:bg-[#f1f3f4]"
                        : "hover:bg-white/[0.08]"
                    )}
                  >
                    <span>Traffic</span>
                    <span className="font-mono text-[10px]">{showTraffic ? "ON" : "OFF"}</span>
                  </button>
                )}
                {liveBusAvailable && (
                  <button
                    type="button"
                    onClick={() => setShowLiveBuses((v) => !v)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-xl px-2.5 py-2 transition",
                      showLiveBuses
                        ? "bg-[#4285F4]/18 text-[#4285F4]"
                        : isLight
                        ? "hover:bg-[#f1f3f4]"
                        : "hover:bg-white/[0.08]"
                    )}
                  >
                    <span>Live buses</span>
                    <span className="font-mono text-[10px]">
                      {showLiveBuses && liveMeta ? (liveMeta.stale ? "STALE" : liveMeta.count) : "OFF"}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleTheme(isLight ? "dark" : "light")}
                  className={cn(
                    "flex w-full items-center justify-between rounded-xl px-2.5 py-2 transition",
                    isLight ? "hover:bg-[#f1f3f4]" : "hover:bg-white/[0.08]"
                  )}
                >
                  <span>Theme</span>
                  <span className="font-mono text-[10px] uppercase">{mapTheme}</span>
                </button>
                <label className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2">
                  <span>Map engine</span>
                  <select
                    aria-label="Map engine"
                    value={preferGoogleMap && hasGoogleJs ? "google" : "openstreetmap"}
                    onChange={(event) => {
                      setMapEngineMessage(null);
                      setPreferGoogleMap(event.target.value === "google");
                    }}
                    className={cn(
                      "max-w-36 rounded-lg border px-2 py-1 text-[10px]",
                      isLight
                        ? "border-[#dadce0] bg-white text-[#202124]"
                        : "border-white/15 bg-[#292a2d] text-[#e8eaed]"
                    )}
                  >
                    <option value="google" disabled={!hasGoogleJs}>
                      Google Maps{hasGoogleJs ? "" : " (key needed)"}
                    </option>
                    <option value="openstreetmap">OpenStreetMap</option>
                  </select>
                </label>
                {!hasGoogleJs && (
                  <p className={cn("px-2.5 pb-2 text-[10px] leading-relaxed", mutedText)}>
                    Google Maps needs a restricted browser key configured for this deployment.
                  </p>
                )}
                {mapEngineMessage && (
                  <p className={cn("px-2.5 pb-2 text-[10px] leading-relaxed", mutedText)} role="status">
                    {mapEngineMessage}
                  </p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => setLayersOpen((v) => !v)}
          className={cn("flex h-11 items-center gap-2 rounded-2xl border px-3.5 text-xs font-medium transition", surface)}
        >
          <Layers className="h-4 w-4 text-[#4285F4]" />
          Layers
        </button>
      </div>

      {/* 6. EXACT GOOGLE MAPS BOTTOM-RIGHT `My Location` BUTTON (above Zoom +/-) */}
      <button
        type="button"
        onClick={() => locateDevice({ fillOrigin: false, zoomIn: true })}
        title="Show my location"
        aria-label="Center on my location"
        className={cn(
          "fixed right-3 bottom-28 z-20 flex h-10 w-10 items-center justify-center rounded-full border transition",
          surface
        )}
      >
        {locating ? (
          <Loader2 className="h-4 w-4 animate-spin text-[#4285F4]" />
        ) : (
          <Navigation className={cn("h-4 w-4", userLocation && "text-[#4285F4]")} />
        )}
      </button>
    </div>
  );
}
