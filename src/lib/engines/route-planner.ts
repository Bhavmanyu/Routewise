import "server-only";

import {
  computeJourneyEmissions,
  type EmissionsCalcOptions,
} from "@/lib/engines/emissions";
import {
  computeAutoFareEstimate,
  computePrivateFuelCost,
  unavailableTransitFare,
  zeroCostActiveFare,
} from "@/lib/engines/fare";
import {
  deduplicateJourneys,
  rankJourneysByWeights,
} from "@/lib/engines/recommendations";
import {
  fetchGoogleMultimodalRoutes,
  getGoogleRoutesStatus,
} from "@/lib/providers/google-routes";
import { geocodeOpenStreetMap } from "@/lib/providers/nominatim";
import { fetchOsrmRoute } from "@/lib/providers/osrm";
import {
  fetchReclaimAlerts,
  fetchReclaimPlan,
  fetchReclaimRoute,
  fetchReclaimStops,
  fetchReclaimSystems,
} from "@/lib/providers/reclaim";
import type {
  GeoPoint,
  JourneyLeg,
  NormalizedJourney,
  ReclaimSystem,
  ServiceAlertSummary,
} from "@/lib/types/mobility";
import { haversineDistanceKm, pathLengthKm } from "@/lib/utils/polyline";

export interface PlanRequestPayload {
  system?: string;
  citySlug?: string;
  from: string;
  to: string;
  fromCoord?: GeoPoint;
  toCoord?: GeoPoint;
  time?: string;
  maxWalkMin?: number;
  maxTransfers?: number;
  accessibleOnly?: boolean;
  weights?: { time: number; cost: number; environment: number };
  includeAuto?: boolean;
  autoBaseInr?: number;
  autoPerKmInr?: number;
  privateVehicle?: {
    carMileageKmPerL?: number;
    fuelPriceInrPerL?: number;
    fuelType?: "petrol" | "diesel";
    carOccupancy?: number;
    twoWheelerMileageKmPerL?: number;
  };
  busAssumptions?: {
    occupancy?: number;
    fuelType?: "mixed" | "diesel" | "cng" | "electric";
  };
}

interface ReclaimPlanLeg {
  bus?: string;
  towards?: string;
  board?: string;
  board_stop_id?: string;
  board_at?: string;
  alight?: string;
  alight_stop_id?: string;
  arrive_at?: string;
  stops?: number;
  every_min?: number | null;
  other_routes_same_stretch?: string[];
  map?: string;
  walk_min?: number;
  walk_m?: number;
  role?: "access" | "change" | "egress";
}

interface ReclaimPlanOption {
  label?: string;
  leave?: string;
  arrive?: string;
  total_min?: number;
  walk_min?: number;
  wait_min?: number;
  ride_min?: number;
  changes?: number;
  legs?: ReclaimPlanLeg[];
}

interface ReclaimPlanResponse {
  system?: string;
  map?: string;
  from?: { name?: string; lat?: number; lon?: number };
  to?: { name?: string; lat?: number; lon?: number };
  time?: { leave_after?: string; timezone?: string };
  options?: ReclaimPlanOption[];
  how?: string;
  source?: string;
  error?: string;
}

interface ReclaimRouteStop {
  id?: string;
  name?: string;
  lat?: number;
  lon?: number;
  min_from_start?: number;
}

function parseClockMinutes(hhmm?: string | null): number | null {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function extractStopsGeometry(
  routePayload: Record<string, unknown> | null,
  boardId?: string,
  alightId?: string,
  boardName?: string,
  alightName?: string
): {
  coords: Array<[number, number]> | null;
  fromCoord?: GeoPoint;
  toCoord?: GeoPoint;
  distM: number | null;
} {
  if (!routePayload) return { coords: null, distM: null };
  const directions = Array.isArray(routePayload.directions)
    ? (routePayload.directions as Array<{ stops?: ReclaimRouteStop[] }>)
    : [];

  for (const dir of directions) {
    const stops = dir.stops ?? [];
    if (stops.length < 2) continue;

    let bIdx = boardId
      ? stops.findIndex((s) => s.id === boardId)
      : -1;
    let aIdx = alightId
      ? stops.findIndex((s) => s.id === alightId)
      : -1;

    if (bIdx === -1 && boardName) {
      const target = boardName.toLowerCase();
      bIdx = stops.findIndex((s) => s.name?.toLowerCase() === target);
    }
    if (aIdx === -1 && alightName) {
      const target = alightName.toLowerCase();
      aIdx = stops.findIndex((s) => s.name?.toLowerCase() === target);
    }

    if (bIdx !== -1 && aIdx !== -1 && bIdx < aIdx) {
      const slice = stops.slice(bIdx, aIdx + 1);
      const coords = slice
        .filter((s) => typeof s.lon === "number" && typeof s.lat === "number")
        .map((s) => [s.lon as number, s.lat as number] as [number, number]);
      if (coords.length >= 2) {
        const km = pathLengthKm(coords) * 1.15; // slight stop-to-stop road factor
        return {
          coords,
          fromCoord: { lat: slice[0].lat!, lon: slice[0].lon!, name: slice[0].name },
          toCoord: {
            lat: slice[slice.length - 1].lat!,
            lon: slice[slice.length - 1].lon!,
            name: slice[slice.length - 1].name,
          },
          distM: Math.round(km * 1000),
        };
      }
    }
  }
  return { coords: null, distM: null };
}

export interface TransitCoverageInfo {
  hasMappedReclaimCity: boolean;
  matchedSystemId: string | null;
  matchedSystemName: string | null;
  liveBusesSupported: boolean;
  googleTransitReturned: boolean;
  notice: string | null;
}

const CITY_ANCHORS: Array<{ id: string; lat: number; lon: number; radiusKm: number }> = [
  { id: "bengaluru", lat: 12.9716, lon: 77.5946, radiusKm: 55 },
  { id: "delhi", lat: 28.6139, lon: 77.209, radiusKm: 65 },
  { id: "mumbai", lat: 19.076, lon: 72.8777, radiusKm: 65 },
  { id: "pune", lat: 18.5204, lon: 73.8567, radiusKm: 50 },
  { id: "indore", lat: 22.7196, lon: 75.8577, radiusKm: 40 },
  { id: "bhopal", lat: 23.2599, lon: 77.4126, radiusKm: 40 },
  { id: "mapsv2", lat: 13.0827, lon: 80.2707, radiusKm: 50 },
  { id: "hyderabad", lat: 17.385, lon: 78.4867, radiusKm: 55 },
  { id: "jaipur", lat: 26.9124, lon: 75.7873, radiusKm: 45 },
  { id: "kochi", lat: 9.9312, lon: 76.2673, radiusKm: 40 },
  { id: "amts", lat: 23.0225, lon: 72.5714, radiusKm: 45 },
  { id: "nagpur", lat: 21.1458, lon: 79.0882, radiusKm: 40 },
  { id: "mangaluru", lat: 12.9141, lon: 74.856, radiusKm: 35 },
  { id: "tricity", lat: 30.7333, lon: 76.7794, radiusKm: 40 },
];

async function resolveReclaimSystemForPoints(
  requestedSystem: string | undefined,
  origin: GeoPoint | null
): Promise<ReclaimSystem | null> {
  if (!origin && requestedSystem) {
    const res = await fetchReclaimSystems();
    return res.data?.systems?.find((s) => s.id === requestedSystem) ?? null;
  }
  if (!origin) return null;

  // Prefer verified anchor distance first so overly broad upstream bboxes (like mangaluru) never mis-match
  const allRes = await fetchReclaimSystems();
  const allSystems = allRes.data?.systems ?? [];
  const byId = new Map(allSystems.map((s) => [s.id, s]));

  for (const a of CITY_ANCHORS) {
    if (haversineDistanceKm(origin, { lat: a.lat, lon: a.lon }) <= a.radiusKm) {
      const sys = byId.get(a.id);
      if (sys) return sys;
    }
  }

  // Fallback to Reclaim geo query for any of the remaining 73 mapped networks (excluding known broad-bbox outlier)
  const geoRes = await fetchReclaimSystems({ lat: origin.lat, lon: origin.lon });
  const candidates = (geoRes.data?.systems ?? []).filter(
    (s) => s.kind === "city" && s.id !== "mangaluru" && s.planner_on_map
  );
  if (candidates.length === 1) return candidates[0];
  if (requestedSystem) {
    const exact = candidates.find((s) => s.id === requestedSystem);
    if (exact) return exact;
  }
  return candidates[0] ?? null;
}

export async function planMultimodalJourneys(req: PlanRequestPayload) {
  const fetchedAt = new Date().toISOString();
  const warnings: string[] = [];
  const alerts: ServiceAlertSummary[] = [];

  const weights = req.weights ?? { time: 40, cost: 30, environment: 30 };
  const carMileage = req.privateVehicle?.carMileageKmPerL ?? 15;
  const fuelPrice = req.privateVehicle?.fuelPriceInrPerL ?? 104;
  const fuelType = req.privateVehicle?.fuelType ?? "petrol";
  const carOcc = req.privateVehicle?.carOccupancy ?? 1.5;
  const twoWMileage = req.privateVehicle?.twoWheelerMileageKmPerL ?? 45;

  const emissionsOpts: EmissionsCalcOptions = {
    busOccupancy: req.busAssumptions?.occupancy ?? 30,
    busFuelType: req.busAssumptions?.fuelType ?? "mixed",
    carMileageKmPerL: carMileage,
    carFuelType: fuelType,
    carOccupancy: carOcc,
    twoWheelerMileageKmPerL: twoWMileage,
  };

  // Resolve origin/destination coordinates FIRST when known, and dynamically discover mapped Reclaim system
  let originPoint: GeoPoint | null = req.fromCoord ?? null;
  let destPoint: GeoPoint | null = req.toCoord ?? null;

  const geocodeInput = async (label: string) => {
    try {
      return await geocodeOpenStreetMap(label);
    } catch (err) {
      warnings.push(
        err instanceof Error
          ? `Location lookup failed: ${err.message}`
          : "Location lookup failed."
      );
      return null;
    }
  };
  const [unresolvedOrigin, unresolvedDestination] = await Promise.all([
    originPoint ? Promise.resolve(null) : geocodeInput(req.from),
    destPoint ? Promise.resolve(null) : geocodeInput(req.to),
  ]);
  if (!originPoint && unresolvedOrigin) {
    originPoint = { ...unresolvedOrigin, name: req.from };
  }
  if (!destPoint && unresolvedDestination) {
    destPoint = { ...unresolvedDestination, name: req.to };
  }

  const matchedSystem = await resolveReclaimSystemForPoints(
    req.system,
    originPoint
  );
  const activeSystemId = matchedSystem?.id ?? null;

  // 1. Reclaim City Transit Plan (only called when a mapped city network exists!)
  const reclaimFromArg = req.fromCoord
    ? `${req.fromCoord.lat.toFixed(5)},${req.fromCoord.lon.toFixed(5)}`
    : req.from;
  const reclaimToArg = req.toCoord
    ? `${req.toCoord.lat.toFixed(5)},${req.toCoord.lon.toFixed(5)}`
    : req.to;

  const reclaimRes = activeSystemId
    ? await fetchReclaimPlan({
        system: activeSystemId,
        from: reclaimFromArg,
        to: reclaimToArg,
        time: req.time,
      })
    : { ok: false, data: null, fetchedAt, cached: false, error: undefined };

  const reclaimData = reclaimRes.data as ReclaimPlanResponse | null;
  if (activeSystemId && (!reclaimRes.ok || !reclaimData)) {
    warnings.push(
      reclaimRes.error || "Local bus timetable returned no itineraries."
    );
  }

  if (!originPoint && typeof reclaimData?.from?.lat === "number" && typeof reclaimData?.from?.lon === "number") {
    originPoint = {
      lat: reclaimData.from.lat,
      lon: reclaimData.from.lon,
      name: reclaimData.from.name ?? req.from,
    };
  }
  if (!destPoint && typeof reclaimData?.to?.lat === "number" && typeof reclaimData?.to?.lon === "number") {
    destPoint = {
      lat: reclaimData.to.lat,
      lon: reclaimData.to.lon,
      name: reclaimData.to.name ?? req.to,
    };
  }

  // Fallback stop lookup if /plan did not resolve coordinates
  if ((!originPoint || !destPoint) && activeSystemId) {
    const [oStop, dStop] = await Promise.all([
      !originPoint
        ? fetchReclaimStops({ system: activeSystemId, q: req.from, limit: 1 })
        : Promise.resolve(null),
      !destPoint
        ? fetchReclaimStops({ system: activeSystemId, q: req.to, limit: 1 })
        : Promise.resolve(null),
    ]);
    const op = (oStop?.data as { places?: Array<{ lat: number; lon: number; name: string }> } | null)?.places?.[0];
    const dp = (dStop?.data as { places?: Array<{ lat: number; lon: number; name: string }> } | null)?.places?.[0];
    if (!originPoint && op) originPoint = { lat: op.lat, lon: op.lon, name: op.name };
    if (!destPoint && dp) destPoint = { lat: dp.lat, lon: dp.lon, name: dp.name };
  }

  // 2. Fetch unique route stop geometries (capped to protect Reclaim fair-use limits!)
  const rawOptions = Array.isArray(reclaimData?.options)
    ? reclaimData.options
    : [];
  const uniqueRoutes = Array.from(
    new Set(
      rawOptions
        .flatMap((opt) => opt.legs ?? [])
        .map((l) => l.bus)
        .filter((b): b is string => Boolean(b))
    )
  ).slice(0, 6);

  const routePayloads = new Map<string, Record<string, unknown>>();
  if (activeSystemId && uniqueRoutes.length > 0) {
    const results = await Promise.all(
      uniqueRoutes.map(async (routeNum) => {
        const res = await fetchReclaimRoute({
          system: activeSystemId,
          route: routeNum,
          limitStops: 160,
        });
        return [routeNum, res.data] as const;
      })
    );
    for (const [routeNum, data] of results) {
      if (data) routePayloads.set(routeNum, data);
    }
  }

  // 3. Fetch active city traffic alerts (graceful, non-blocking)
  if (activeSystemId && matchedSystem?.alerts) {
    const alertsRes = await fetchReclaimAlerts({
      system: activeSystemId,
      kind: "alerts",
      limit: 5,
    });
    const feats = Array.isArray(
      (alertsRes.data as { features?: unknown[] } | null)?.features
    )
      ? ((alertsRes.data as { features: Array<{ properties?: Record<string, unknown> }> }).features)
      : [];
    for (const f of feats.slice(0, 4)) {
      const p = f.properties;
      if (p?.text) {
        alerts.push({
          id: String(p.id ?? ""),
          title: `${p.place ? `${p.place}: ` : ""}${String(p.text).replace(/\n+/g, " ").slice(0, 140)}`,
          severity: Number(p.severity ?? 0) >= 0.7 ? "SEVERE" : "WARNING",
          source: String(p.agency ?? "Traffic advisory"),
          updatedAt:
            typeof p.start === "number"
              ? new Date(p.start * 1000).toISOString()
              : null,
        });
      }
    }
  }

  // 4. Normalize Reclaim City transit itineraries
  const transitJourneys: NormalizedJourney[] = rawOptions.map((opt, oIdx) => {
    const rawLegs = opt.legs ?? [];
    const legs: JourneyLeg[] = rawLegs.map((rl, lIdx) => {
      if (rl.bus) {
        const depM = parseClockMinutes(rl.board_at);
        const arrM = parseClockMinutes(rl.arrive_at);
        const dur =
          depM !== null && arrM !== null && arrM >= depM
            ? arrM - depM
            : arrM !== null && depM !== null
            ? arrM + 1440 - depM
            : Math.max(5, (rl.stops ?? 4) * 2);

        const enriched = extractStopsGeometry(
          routePayloads.get(rl.bus) ?? null,
          rl.board_stop_id,
          rl.alight_stop_id,
          rl.board,
          rl.alight
        );

        return {
          index: lIdx,
          mode: "BUS",
          role: "ride",
          fromName: rl.board ?? "Stop",
          fromStopId: rl.board_stop_id,
          fromCoord: enriched.fromCoord,
          toName: rl.alight ?? "Stop",
          toStopId: rl.alight_stop_id,
          toCoord: enriched.toCoord,
          departureTime: rl.board_at ?? null,
          arrivalTime: rl.arrive_at ?? null,
          durationMin: Math.max(1, dur),
          distanceM: enriched.distM,
          stopsCount: rl.stops,
          lineNumber: rl.bus,
          lineName: rl.bus,
          towards: rl.towards ?? null,
          everyMin: rl.every_min ?? null,
          otherRoutesSameStretch: rl.other_routes_same_stretch ?? [],
          vehicleAttributes: {
            electricVerified: false, // Never guess electric without verified API tag
          },
          geometry: enriched.coords ?? undefined,
          deepLink: rl.map ?? null,
          dataState: "SCHEDULED",
        };
      }

      return {
        index: lIdx,
        mode: "WALK",
        role: rl.role ?? (lIdx === 0 ? "access" : lIdx === rawLegs.length - 1 ? "egress" : "change"),
        fromName: lIdx === 0 ? originPoint?.name ?? req.from : "Transfer stop",
        toName: lIdx === rawLegs.length - 1 ? destPoint?.name ?? req.to : "Next stop",
        durationMin: Math.max(1, rl.walk_min ?? 2),
        distanceM: rl.walk_m ?? (rl.walk_min ?? 2) * 75,
        dataState: "ESTIMATED",
      };
    });

    // Stitch walk leg coordinates to adjacent bus stops for clean continuous map lines
    for (let i = 0; i < legs.length; i++) {
      if (legs[i].mode === "WALK") {
        const prev = legs[i - 1];
        const next = legs[i + 1];
        const startC =
          prev?.toCoord ?? (i === 0 ? originPoint ?? undefined : undefined);
        const endC =
          next?.fromCoord ??
          (i === legs.length - 1 ? destPoint ?? undefined : undefined);
        if (startC && endC) {
          legs[i].fromCoord = startC;
          legs[i].toCoord = endC;
          legs[i].geometry = [
            [startC.lon, startC.lat],
            [endC.lon, endC.lat],
          ];
        }
      }
    }

    const totalDistM = legs.reduce(
      (sum, l) => (l.distanceM !== null ? sum + l.distanceM : sum),
      0
    );
    const hasAllDist = legs.every((l) => l.distanceM !== null);
    const busNumbers = legs
      .filter((l) => l.mode !== "WALK")
      .map((l) => l.lineNumber || "Bus");
    const sig = legs
      .filter((l) => l.mode !== "WALK")
      .map((l) => `${l.mode}:${l.lineNumber}:${l.fromName}:${l.toName}`)
      .join("|");

    return {
      id: `reclaim-${req.system ?? "auto"}-${oIdx}-${busNumbers.join("_")}`,
      fingerprint: sig || `reclaim-${oIdx}`,
      provider: "reclaim",
      providerLabel: "Reclaim City",
      categoryTags: [],
      modesUsed: Array.from(new Set(legs.map((l) => l.mode))),
      summaryLabel:
        busNumbers.length > 0 ? busNumbers.join(" → ") : "Transit itinerary",
      departureTime: opt.leave ?? null,
      arrivalTime: opt.arrive ?? null,
      totalDurationMin: opt.total_min ?? legs.reduce((s, l) => s + l.durationMin, 0),
      walkDurationMin: opt.walk_min ?? 0,
      waitDurationMin: opt.wait_min ?? 0,
      rideDurationMin: opt.ride_min ?? 0,
      totalDistanceKm: hasAllDist && totalDistM > 0
        ? Number((totalDistM / 1000).toFixed(2))
        : totalDistM > 0
        ? Number((totalDistM / 1000).toFixed(2))
        : null,
      transfers: opt.changes ?? Math.max(0, busNumbers.length - 1),
      legs,
      fare: unavailableTransitFare(
        "Reclaim City timetable API does not supply official bus fares. Displaying Fare unavailable (never ₹0)."
      ),
      emissions: computeJourneyEmissions(legs, emissionsOpts),
      alerts: alerts.slice(0, 2),
      provenance: {
        provider: reclaimData?.source ?? "Reclaim City Transit API",
        state: "SCHEDULED",
        fetchedAt,
        sourceUrl: reclaimData?.map ?? "https://api.reclaim.city/docs/",
        note: reclaimData?.how ?? "Weekday RAPTOR timetable plan.",
      },
    };
  });

  // 5. Filter by user constraints if requested
  const filteredTransit = transitJourneys.filter((j) => {
    if (typeof req.maxWalkMin === "number" && j.walkDurationMin > req.maxWalkMin) {
      return false;
    }
    if (typeof req.maxTransfers === "number" && j.transfers > req.maxTransfers) {
      return false;
    }
    return true;
  });

  // 6. Google Routes API v2 (auto-activates when GOOGLE_MAPS_API_KEY is configured!)
  const googleStatus = getGoogleRoutesStatus();
  let googleJourneys: NormalizedJourney[] = [];
  let googleHasCar = false;
  let googleHasTwoWheeler = false;

  if (googleStatus.configured && originPoint && destPoint) {
    const [gTransit, gFewer, gDrive, gTwoW] = await Promise.all([
      fetchGoogleMultimodalRoutes({
        origin: originPoint,
        destination: destPoint,
        travelMode: "TRANSIT",
      }),
      fetchGoogleMultimodalRoutes({
        origin: originPoint,
        destination: destPoint,
        travelMode: "TRANSIT",
        preference: "FEWER_TRANSFERS",
      }),
      fetchGoogleMultimodalRoutes({
        origin: originPoint,
        destination: destPoint,
        travelMode: "DRIVE",
      }),
      fetchGoogleMultimodalRoutes({
        origin: originPoint,
        destination: destPoint,
        travelMode: "TWO_WHEELER",
      }),
    ]);

    if (!gTransit.ok && gTransit.error) warnings.push(`Google Transit: ${gTransit.error}`);

    const gDrivePriced = gDrive.journeys.map((j) => {
      googleHasCar = true;
      return {
        ...j,
        fare: computePrivateFuelCost({
          mode: "CAR",
          distanceKm: j.totalDistanceKm,
          mileageKmPerL: carMileage,
          fuelPricePerL: fuelPrice,
          occupancy: carOcc,
          fuelType,
        }),
        alerts: alerts.slice(0, 2),
        emissions: computeJourneyEmissions(j.legs, emissionsOpts),
      };
    });

    const gTwoWPriced = gTwoW.journeys.map((j) => {
      googleHasTwoWheeler = true;
      return {
        ...j,
        fare: computePrivateFuelCost({
          mode: "TWO_WHEELER",
          distanceKm: j.totalDistanceKm,
          mileageKmPerL: twoWMileage,
          fuelPricePerL: fuelPrice,
          occupancy: 1,
          fuelType: "petrol",
        }),
        emissions: computeJourneyEmissions(j.legs, emissionsOpts),
      };
    });

    const gTransitEnriched = [...gTransit.journeys, ...gFewer.journeys].map((j) => ({
      ...j,
      alerts: alerts.slice(0, 2),
      emissions: computeJourneyEmissions(j.legs, emissionsOpts),
    }));

    googleJourneys = [...gTransitEnriched, ...gDrivePriced, ...gTwoWPriced];
  }

  // 7. OSRM road baselines (provides Bike/Walk/Auto always, and Car/2W backup if Google unavailable or quota-capped!)
  const privateJourneys: NormalizedJourney[] = [];
  if (originPoint && destPoint) {
    const [driveOsrm, walkOsrm, cycleOsrm] = await Promise.all([
      !googleHasCar || !googleHasTwoWheeler || req.includeAuto
        ? fetchOsrmRoute({ profile: "driving", from: originPoint, to: destPoint })
        : Promise.resolve(null),
      fetchOsrmRoute({ profile: "walking", from: originPoint, to: destPoint }),
      fetchOsrmRoute({ profile: "cycling", from: originPoint, to: destPoint }),
    ]);

    const driveDistKm = driveOsrm?.distanceM ? driveOsrm.distanceM / 1000 : null;
    const urbanCarMin = driveDistKm
      ? Math.max(driveOsrm?.durationMin ?? 1, Math.round((driveDistKm / 24) * 60))
      : driveOsrm?.durationMin ?? 10;

    if (driveOsrm) {
      const carLeg: JourneyLeg = {
        index: 0,
        mode: "CAR",
        role: "direct",
        fromName: originPoint.name ?? req.from,
        fromCoord: originPoint,
        toName: destPoint.name ?? req.to,
        toCoord: destPoint,
        durationMin: urbanCarMin,
        distanceM: driveOsrm.distanceM,
        geometry: driveOsrm.geometry ?? undefined,
        dataState: "ESTIMATED",
      };

      if (!googleHasCar) {
        privateJourneys.push({
          id: "osrm-car",
          fingerprint: "direct:CAR",
          provider: "local-estimator",
          providerLabel: driveOsrm.isFallbackEstimate ? "Distance Estimate" : "OSRM Road",
          categoryTags: [],
          modesUsed: ["CAR"],
          summaryLabel: "Private Car",
          departureTime: req.time ?? null,
          arrivalTime: null,
          totalDurationMin: urbanCarMin,
          walkDurationMin: 0,
          waitDurationMin: 0,
          rideDurationMin: urbanCarMin,
          totalDistanceKm: driveDistKm ? Number(driveDistKm.toFixed(2)) : null,
          transfers: 0,
          legs: [carLeg],
          fare: computePrivateFuelCost({
            mode: "CAR",
            distanceKm: driveDistKm,
            mileageKmPerL: carMileage,
            fuelPricePerL: fuelPrice,
            occupancy: carOcc,
            fuelType,
          }),
          emissions: computeJourneyEmissions([carLeg], emissionsOpts),
          alerts: alerts.slice(0, 2),
          provenance: {
            provider: driveOsrm.source,
            state: "ESTIMATED",
            fetchedAt,
            note:
              driveOsrm.note ??
              "Duration reflects static OSM network with conservative 24 km/h urban cap (no live traffic).",
          },
        });
      }

      if (!googleHasTwoWheeler) {
        const twoWMin = driveDistKm
          ? Math.max(1, Math.round((driveDistKm / 27) * 60))
          : Math.max(1, Math.round(urbanCarMin * 0.9));
        const twoWLeg: JourneyLeg = {
          ...carLeg,
          mode: "TWO_WHEELER",
          durationMin: twoWMin,
        };
        privateJourneys.push({
          id: "osrm-two-wheeler",
          fingerprint: "direct:TWO_WHEELER",
          provider: "local-estimator",
          providerLabel: driveOsrm.isFallbackEstimate ? "Distance Estimate" : "OSRM Road",
          categoryTags: [],
          modesUsed: ["TWO_WHEELER"],
          summaryLabel: "Two-Wheeler",
          departureTime: req.time ?? null,
          arrivalTime: null,
          totalDurationMin: twoWMin,
          walkDurationMin: 0,
          waitDurationMin: 0,
          rideDurationMin: twoWMin,
          totalDistanceKm: driveDistKm ? Number(driveDistKm.toFixed(2)) : null,
          transfers: 0,
          legs: [twoWLeg],
          fare: computePrivateFuelCost({
            mode: "TWO_WHEELER",
            distanceKm: driveDistKm,
            mileageKmPerL: twoWMileage,
            fuelPricePerL: fuelPrice,
            occupancy: 1,
            fuelType: "petrol",
          }),
          emissions: computeJourneyEmissions([twoWLeg], emissionsOpts),
          alerts: [],
          provenance: {
            provider: driveOsrm.source,
            state: "ESTIMATED",
            fetchedAt,
            note: "Two-wheeler speed & fuel spend estimated from user-configurable mileage.",
          },
        });
      }

      if (req.includeAuto) {
        const autoLeg: JourneyLeg = {
          ...carLeg,
          mode: "AUTO_RICKSHAW",
          durationMin: Math.max(1, urbanCarMin + 3),
        };
        privateJourneys.push({
          id: "osrm-auto",
          fingerprint: "direct:AUTO_RICKSHAW",
          provider: "local-estimator",
          providerLabel: "User Auto Estimate",
          categoryTags: [],
          modesUsed: ["AUTO_RICKSHAW"],
          summaryLabel: "Auto-Rickshaw",
          departureTime: req.time ?? null,
          arrivalTime: null,
          totalDurationMin: autoLeg.durationMin,
          walkDurationMin: 0,
          waitDurationMin: 3,
          rideDurationMin: urbanCarMin,
          totalDistanceKm: driveDistKm ? Number(driveDistKm.toFixed(2)) : null,
          transfers: 0,
          legs: [autoLeg],
          fare: computeAutoFareEstimate({
            distanceKm: driveDistKm,
            baseFareInr: req.autoBaseInr ?? 30,
            perKmInr: req.autoPerKmInr ?? 15,
          }),
          emissions: computeJourneyEmissions([autoLeg], emissionsOpts),
          alerts: [],
          provenance: {
            provider: "OSRM road distance + user-configured meter rate",
            state: "USER-INPUT",
            fetchedAt,
          },
        });
      }
    }

    const straightKm = haversineDistanceKm(originPoint, destPoint);
    if (straightKm <= 20) {
      const bikeDistKm = cycleOsrm.distanceM ? cycleOsrm.distanceM / 1000 : straightKm * 1.25;
      const bikeMin = Math.max(2, Math.round((bikeDistKm / 14) * 60));
      const bikeLeg: JourneyLeg = {
        index: 0,
        mode: "BIKE",
        role: "direct",
        fromName: originPoint.name ?? req.from,
        fromCoord: originPoint,
        toName: destPoint.name ?? req.to,
        toCoord: destPoint,
        durationMin: bikeMin,
        distanceM: Math.round(bikeDistKm * 1000),
        geometry: cycleOsrm.geometry ?? driveOsrm?.geometry ?? undefined,
        dataState: "ESTIMATED",
      };
      privateJourneys.push({
        id: "osrm-bike",
        fingerprint: "direct:BIKE",
        provider: "local-estimator",
        providerLabel: cycleOsrm.isFallbackEstimate ? "Distance Estimate" : "OSRM Road",
        categoryTags: [],
        modesUsed: ["BIKE"],
        summaryLabel: "Cycling",
        departureTime: req.time ?? null,
        arrivalTime: null,
        totalDurationMin: bikeMin,
        walkDurationMin: 0,
        waitDurationMin: 0,
        rideDurationMin: bikeMin,
        totalDistanceKm: Number(bikeDistKm.toFixed(2)),
        transfers: 0,
        legs: [bikeLeg],
        fare: zeroCostActiveFare("BIKE"),
        emissions: computeJourneyEmissions([bikeLeg], emissionsOpts),
        alerts: [],
        provenance: {
          provider: cycleOsrm.source,
          state: "ESTIMATED",
          fetchedAt,
          note: "Estimated at ~14 km/h urban cycling pace.",
        },
      });
    }

    if (straightKm <= 8) {
      const walkDistKm = walkOsrm.distanceM ? walkOsrm.distanceM / 1000 : straightKm * 1.22;
      const walkMin = Math.max(2, Math.round((walkDistKm / 4.6) * 60));
      const walkLeg: JourneyLeg = {
        index: 0,
        mode: "WALK",
        role: "direct",
        fromName: originPoint.name ?? req.from,
        fromCoord: originPoint,
        toName: destPoint.name ?? req.to,
        toCoord: destPoint,
        durationMin: walkMin,
        distanceM: Math.round(walkDistKm * 1000),
        geometry: walkOsrm.geometry ?? undefined,
        dataState: "ESTIMATED",
      };
      privateJourneys.push({
        id: "osrm-walk",
        fingerprint: "direct:WALK",
        provider: "local-estimator",
        providerLabel: walkOsrm.isFallbackEstimate ? "Distance Estimate" : "OSRM Road",
        categoryTags: [],
        modesUsed: ["WALK"],
        summaryLabel: "Walk",
        departureTime: req.time ?? null,
        arrivalTime: null,
        totalDurationMin: walkMin,
        walkDurationMin: walkMin,
        waitDurationMin: 0,
        rideDurationMin: 0,
        totalDistanceKm: Number(walkDistKm.toFixed(2)),
        transfers: 0,
        legs: [walkLeg],
        fare: zeroCostActiveFare("WALK"),
        emissions: computeJourneyEmissions([walkLeg], emissionsOpts),
        alerts: [],
        provenance: {
          provider: walkOsrm.source,
          state: "ESTIMATED",
          fetchedAt,
          note: "Estimated at ~4.6 km/h walking pace.",
        },
      });
    }
  }

  const combined = deduplicateJourneys([
    ...googleJourneys,
    ...filteredTransit,
    ...privateJourneys,
  ]);

  const ranked = rankJourneysByWeights(combined, weights);
  const googleTransitReturned = googleJourneys.some((j) =>
    j.modesUsed.some((m) =>
      ["BUS", "ELECTRIC_BUS", "BRT", "METRO", "SUBURBAN_RAIL", "TRAIN", "MONORAIL"].includes(m)
    )
  );
  const hasAnyTransit = ranked.some((j) =>
    j.modesUsed.some((m) =>
      ["BUS", "ELECTRIC_BUS", "BRT", "METRO", "SUBURBAN_RAIL", "TRAIN", "MONORAIL"].includes(m)
    )
  );

  const transitCoverage: TransitCoverageInfo = {
    hasMappedReclaimCity: Boolean(matchedSystem),
    matchedSystemId: activeSystemId,
    matchedSystemName: matchedSystem?.name ?? null,
    liveBusesSupported: Boolean(matchedSystem?.live_buses),
    googleTransitReturned,
    notice: hasAnyTransit
      ? null
      : matchedSystem
      ? `No direct public transit itinerary found between these stops on ${matchedSystem.name}. Showing road, cycling & walking options.`
      : "Public transit schedules & live bus GPS are not mapped for this city yet. Showing live road, traffic, walking & cycling options.",
  };

  return {
    ok: true,
    origin: originPoint,
    destination: destPoint,
    journeys: ranked,
    alerts,
    warnings,
    transitCoverage,
    providers: {
      reclaim: {
        ok: reclaimRes.ok,
        optionsReturned: rawOptions.length,
        optionsAfterFilter: filteredTransit.length,
        source: reclaimData?.source ?? (matchedSystem ? matchedSystem.name : "Not mapped here"),
        mapUrl: reclaimData?.map ?? null,
      },
      googleRoutes: googleStatus,
    },
    fetchedAt,
  };
}
