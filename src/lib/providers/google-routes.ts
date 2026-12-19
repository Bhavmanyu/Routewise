import "server-only";

import { getServerConfig, isGoogleRoutesConfigured } from "@/lib/config/env";
import { unavailableTransitFare } from "@/lib/engines/fare";
import type {
  DataFreshnessState,
  GeoPoint,
  JourneyFare,
  JourneyLeg,
  NormalizedJourney,
  TransportMode,
} from "@/lib/types/mobility";
import { decodeEncodedPolyline } from "@/lib/utils/polyline";
import { reserveGoogleQuota } from "@/lib/utils/quota-guard";

export interface GoogleRoutesStatus {
  configured: boolean;
  state: DataFreshnessState;
  message: string;
  docsUrl: string;
  demoKeyUrl: string;
  envVarName: "GOOGLE_MAPS_API_KEY";
}

export function getGoogleRoutesStatus(): GoogleRoutesStatus {
  const configured = isGoogleRoutesConfigured();
  return {
    configured,
    state: configured ? "LIVE" : "UNAVAILABLE",
    message: configured
      ? "Google Routes API connected for live traffic ETAs, Metro/Rail/Bus multimodal routing, and Google-returned fares."
      : "Optional: add GOOGLE_MAPS_API_KEY in .env.local to unlock Metro/Rail routing, live traffic ETAs, and fares.",
    docsUrl: "https://developers.google.com/maps/documentation/routes/transit-route",
    demoKeyUrl: "https://mapsplatform.google.com/maps-demo-key/",
    envVarName: "GOOGLE_MAPS_API_KEY",
  };
}

interface GoogleMoney {
  currencyCode?: string;
  units?: string;
  nanos?: number;
}

interface GoogleRouteStep {
  travelMode?: string;
  distanceMeters?: number;
  staticDuration?: string;
  polyline?: { encodedPolyline?: string };
  startLocation?: { latLng?: { latitude: number; longitude: number } };
  endLocation?: { latLng?: { latitude: number; longitude: number } };
  transitDetails?: {
    stopDetails?: {
      arrivalStop?: { name?: string; location?: { latLng?: { latitude: number; longitude: number } } };
      departureStop?: { name?: string; location?: { latLng?: { latitude: number; longitude: number } } };
      arrivalTime?: string;
      departureTime?: string;
    };
    localizedValues?: {
      arrivalTime?: { time?: { text?: string } };
      departureTime?: { time?: { text?: string } };
    };
    headsign?: string;
    stopCount?: number;
    transitLine?: {
      name?: string;
      nameShort?: string;
      vehicle?: { type?: string; name?: { text?: string } };
    };
  };
}

interface GoogleRouteResponse {
  routes?: Array<{
    duration?: string;
    staticDuration?: string;
    distanceMeters?: number;
    polyline?: { encodedPolyline?: string };
    travelAdvisory?: { transitFare?: GoogleMoney };
    localizedValues?: { transitFare?: { text?: string } };
    legs?: Array<{
      duration?: string;
      staticDuration?: string;
      distanceMeters?: number;
      startLocation?: { latLng?: { latitude: number; longitude: number } };
      endLocation?: { latLng?: { latitude: number; longitude: number } };
      steps?: GoogleRouteStep[];
    }>;
  }>;
  error?: { message?: string; status?: string };
}

const routeCache = new Map<string, { expiresAt: number; journeys: NormalizedJourney[] }>();
const FIVE_MIN_MS = 5 * 60 * 1000;

function parseSeconds(duration?: string): number {
  if (!duration) return 0;
  const n = Number(duration.replace(/s$/, ""));
  return Number.isFinite(n) ? n / 60 : 0;
}

function moneyToNumber(m?: GoogleMoney): number | null {
  if (!m) return null;
  const units = Number(m.units ?? "0");
  const nanos = Number(m.nanos ?? 0) / 1e9;
  if (!Number.isFinite(units) || !Number.isFinite(nanos)) return null;
  return Number((units + nanos).toFixed(2));
}

function mapGoogleVehicleType(type?: string): TransportMode {
  switch (type) {
    case "SUBWAY":
    case "METRO_RAIL":
    case "LIGHT_RAIL":
      return "METRO";
    case "COMMUTER_TRAIN":
    case "RAIL":
      return "SUBURBAN_RAIL";
    case "HEAVY_RAIL":
    case "HIGH_SPEED_TRAIN":
    case "LONG_DISTANCE_TRAIN":
      return "TRAIN";
    case "MONORAIL":
      return "MONORAIL";
    case "BUS":
    case "INTERCITY_BUS":
    case "TROLLEYBUS":
    case "SHARE_TAXI":
    default:
      return "BUS";
  }
}

export async function fetchGoogleMultimodalRoutes(params: {
  origin: GeoPoint;
  destination: GeoPoint;
  departureTimeIso?: string;
  preference?: "FEWER_TRANSFERS" | "LESS_WALKING";
  travelMode?: "TRANSIT" | "DRIVE" | "WALK" | "BICYCLE" | "TWO_WHEELER";
}): Promise<{ ok: boolean; journeys: NormalizedJourney[]; cached?: boolean; error?: string }> {
  const { googleMapsApiKey } = getServerConfig();
  if (!googleMapsApiKey) {
    return { ok: false, journeys: [], error: "GOOGLE_MAPS_API_KEY not configured" };
  }

  const mode = params.travelMode ?? "TRANSIT";
  const cacheKey = [
    mode,
    params.preference ?? "",
    params.origin.lat.toFixed(3),
    params.origin.lon.toFixed(3),
    params.destination.lat.toFixed(3),
    params.destination.lon.toFixed(3),
  ].join("|");

  const hit = routeCache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    return { ok: true, journeys: hit.journeys, cached: true };
  }

  const quota = reserveGoogleQuota("routes");
  if (!quota.allowed) {
    return { ok: false, journeys: [], error: quota.reason };
  }

  const body: Record<string, unknown> = {
    origin: {
      location: {
        latLng: { latitude: params.origin.lat, longitude: params.origin.lon },
      },
    },
    destination: {
      location: {
        latLng: { latitude: params.destination.lat, longitude: params.destination.lon },
      },
    },
    travelMode: mode,
    computeAlternativeRoutes: mode === "TRANSIT",
    languageCode: "en-IN",
    units: "METRIC",
  };

  if (mode === "TRANSIT") {
    if (params.departureTimeIso) {
      body.departureTime = params.departureTimeIso;
    }
    if (params.preference) {
      body.transitPreferences = { routingPreference: params.preference };
    }
  } else if (mode === "DRIVE" || mode === "TWO_WHEELER") {
    body.routingPreference = "TRAFFIC_AWARE";
  }

  const fieldMask = [
    "routes.duration",
    "routes.staticDuration",
    "routes.distanceMeters",
    "routes.polyline.encodedPolyline",
    "routes.travelAdvisory.transitFare",
    "routes.localizedValues.transitFare",
    "routes.legs.duration",
    "routes.legs.staticDuration",
    "routes.legs.distanceMeters",
    "routes.legs.startLocation",
    "routes.legs.endLocation",
    "routes.legs.steps.travelMode",
    "routes.legs.steps.distanceMeters",
    "routes.legs.steps.staticDuration",
    "routes.legs.steps.polyline.encodedPolyline",
    "routes.legs.steps.startLocation",
    "routes.legs.steps.endLocation",
    "routes.legs.steps.transitDetails",
  ].join(",");

  try {
    const res = await fetch(
      "https://routes.googleapis.com/directions/v2:computeRoutes",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": googleMapsApiKey,
          "X-Goog-FieldMask": fieldMask,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      }
    );

    const data = (await res.json()) as GoogleRouteResponse;
    if (!res.ok || data.error) {
      return {
        ok: false,
        journeys: [],
        error: data.error?.message || `Google Routes HTTP ${res.status}`,
      };
    }

    const fetchedAt = new Date().toISOString();
    const journeys: NormalizedJourney[] = (data.routes ?? []).map((route, idx) => {
      const steps = route.legs?.flatMap((l) => l.steps ?? []) ?? [];
      const legs: JourneyLeg[] =
        steps.length > 0
          ? steps.map((step, sIdx) => {
              const td = step.transitDetails;
              const stepMode: TransportMode =
                step.travelMode === "TRANSIT"
                  ? mapGoogleVehicleType(td?.transitLine?.vehicle?.type)
                  : step.travelMode === "WALK"
                  ? "WALK"
                  : step.travelMode === "BICYCLE"
                  ? "BIKE"
                  : step.travelMode === "TWO_WHEELER"
                  ? "TWO_WHEELER"
                  : "CAR";

              const geom = step.polyline?.encodedPolyline
                ? decodeEncodedPolyline(step.polyline.encodedPolyline)
                : undefined;

              const isWalk = stepMode === "WALK";
              const role: JourneyLeg["role"] = isWalk
                ? sIdx === 0
                  ? "access"
                  : sIdx === steps.length - 1
                  ? "egress"
                  : "change"
                : mode === "TRANSIT"
                ? "ride"
                : "direct";

              return {
                index: sIdx,
                mode: stepMode,
                role,
                fromName:
                  td?.stopDetails?.departureStop?.name ??
                  (sIdx === 0 ? params.origin.name ?? "Origin" : "Transfer"),
                fromCoord: td?.stopDetails?.departureStop?.location?.latLng
                  ? {
                      lat: td.stopDetails.departureStop.location.latLng.latitude,
                      lon: td.stopDetails.departureStop.location.latLng.longitude,
                    }
                  : step.startLocation?.latLng
                  ? {
                      lat: step.startLocation.latLng.latitude,
                      lon: step.startLocation.latLng.longitude,
                    }
                  : undefined,
                toName:
                  td?.stopDetails?.arrivalStop?.name ??
                  (sIdx === steps.length - 1 ? params.destination.name ?? "Destination" : "Transfer"),
                toCoord: td?.stopDetails?.arrivalStop?.location?.latLng
                  ? {
                      lat: td.stopDetails.arrivalStop.location.latLng.latitude,
                      lon: td.stopDetails.arrivalStop.location.latLng.longitude,
                    }
                  : step.endLocation?.latLng
                  ? {
                      lat: step.endLocation.latLng.latitude,
                      lon: step.endLocation.latLng.longitude,
                    }
                  : undefined,
                departureTime: td?.localizedValues?.departureTime?.time?.text ?? null,
                arrivalTime: td?.localizedValues?.arrivalTime?.time?.text ?? null,
                durationMin: Math.max(1, Math.round(parseSeconds(step.staticDuration))),
                distanceM: step.distanceMeters ?? null,
                stopsCount: td?.stopCount,
                lineNumber: td?.transitLine?.nameShort ?? td?.transitLine?.name ?? null,
                lineName: td?.transitLine?.name ?? null,
                towards: td?.headsign ?? null,
                encodedPolyline: step.polyline?.encodedPolyline ?? null,
                geometry: geom,
                dataState: "LIVE",
              };
            })
          : [
              {
                index: 0,
                mode: mode === "BICYCLE" ? "BIKE" : mode === "WALK" ? "WALK" : mode === "TWO_WHEELER" ? "TWO_WHEELER" : "CAR",
                role: "direct",
                fromName: params.origin.name ?? "Origin",
                fromCoord: params.origin,
                toName: params.destination.name ?? "Destination",
                toCoord: params.destination,
                durationMin: Math.max(1, Math.round(parseSeconds(route.duration))),
                distanceM: route.distanceMeters ?? null,
                encodedPolyline: route.polyline?.encodedPolyline ?? null,
                geometry: route.polyline?.encodedPolyline
                  ? decodeEncodedPolyline(route.polyline.encodedPolyline)
                  : undefined,
                dataState: "LIVE",
              },
            ];

      // For DRIVE / TWO_WHEELER / BICYCLE / WALK collapse steps into one clean map leg
      const finalLegs: JourneyLeg[] =
        mode === "TRANSIT"
          ? legs
          : [
              {
                index: 0,
                mode:
                  mode === "DRIVE"
                    ? "CAR"
                    : mode === "TWO_WHEELER"
                    ? "TWO_WHEELER"
                    : mode === "BICYCLE"
                    ? "BIKE"
                    : "WALK",
                role: "direct",
                fromName: params.origin.name ?? "Origin",
                fromCoord: params.origin,
                toName: params.destination.name ?? "Destination",
                toCoord: params.destination,
                durationMin: Math.max(1, Math.round(parseSeconds(route.duration))),
                distanceM: route.distanceMeters ?? null,
                encodedPolyline: route.polyline?.encodedPolyline ?? null,
                geometry: route.polyline?.encodedPolyline
                  ? decodeEncodedPolyline(route.polyline.encodedPolyline)
                  : legs.flatMap((l) => l.geometry ?? []),
                dataState: "LIVE",
              },
            ];

      const modesUsed = Array.from(new Set(finalLegs.map((l) => l.mode)));
      const rideLegs = finalLegs.filter((l) => l.role === "ride");
      const transfers = Math.max(0, rideLegs.length - 1);
      const totalDurationMin = Math.max(1, Math.round(parseSeconds(route.duration)));
      const staticMin = route.staticDuration
        ? Math.round(parseSeconds(route.staticDuration))
        : null;
      const trafficDelayMin =
        staticMin !== null && (mode === "DRIVE" || mode === "TWO_WHEELER")
          ? Math.max(0, totalDurationMin - staticMin)
          : 0;

      const walkDurationMin = finalLegs
        .filter((l) => l.mode === "WALK")
        .reduce((sum, l) => sum + l.durationMin, 0);
      const rideDurationMin = finalLegs
        .filter((l) => l.mode !== "WALK")
        .reduce((sum, l) => sum + l.durationMin, 0);
      const waitDurationMin = Math.max(0, totalDurationMin - walkDurationMin - rideDurationMin);

      // Google ONLY returns transitFare when complete for ALL steps.
      const fareVal = moneyToNumber(route.travelAdvisory?.transitFare);
      const fareCurrency = route.travelAdvisory?.transitFare?.currencyCode || "INR";
      const fare: JourneyFare =
        mode !== "TRANSIT"
          ? unavailableTransitFare("Fuel cost computed from user settings.")
          : fareVal !== null
          ? {
              total: fareVal,
              perPassenger: fareVal,
              currency: fareCurrency,
              state: "SCHEDULED",
              complete: true,
              source: "Google Routes API (complete itinerary fare)",
              lastVerifiedAt: fetchedAt,
              breakdown: [
                {
                  label: "Complete transit fare",
                  mode: modesUsed.find((m) => m !== "WALK") ?? "BUS",
                  amount: fareVal,
                  currency: fareCurrency,
                  state: "SCHEDULED",
                  source: "Google Routes API",
                  verifiedAt: fetchedAt,
                },
              ],
            }
          : unavailableTransitFare(
              "Google Routes only returns fares when every step is priced; displaying Fare unavailable."
            );

      const sig =
        mode === "TRANSIT"
          ? finalLegs
              .filter((l) => l.mode !== "WALK")
              .map((l) => `${l.mode}:${l.lineNumber ?? ""}:${l.fromName}:${l.toName}`)
              .join("|")
          : `direct:${finalLegs[0].mode}`;

      const firstDep = finalLegs.find((l) => l.departureTime)?.departureTime ?? null;
      const lastArr = [...finalLegs].reverse().find((l) => l.arrivalTime)?.arrivalTime ?? null;

      return {
        id: `google-${mode.toLowerCase()}-${params.preference ?? "std"}-${idx}`,
        fingerprint: sig || `${mode}-${Math.round((route.distanceMeters ?? 0) / 100)}`,
        provider: "google-routes",
        providerLabel:
          trafficDelayMin > 0
            ? `Google Live (+${trafficDelayMin}m traffic)`
            : "Google Routes Live",
        categoryTags: [],
        modesUsed,
        summaryLabel:
          mode === "DRIVE"
            ? "Private Car (Live traffic)"
            : mode === "TWO_WHEELER"
            ? "Two-Wheeler (Live traffic)"
            : mode === "BICYCLE"
            ? "Cycling"
            : mode === "WALK"
            ? "Walk"
            : rideLegs.length > 0
            ? rideLegs
                .map((l) => l.lineNumber || l.mode.replace("_", " "))
                .join(" → ")
            : "Transit",
        departureTime: firstDep,
        arrivalTime: lastArr,
        totalDurationMin,
        walkDurationMin,
        waitDurationMin,
        rideDurationMin,
        totalDistanceKm:
          typeof route.distanceMeters === "number"
            ? Number((route.distanceMeters / 1000).toFixed(2))
            : null,
        transfers,
        legs: finalLegs,
        fare,
        emissions: {
          kgCo2ePerPassenger: null,
          state: "UNAVAILABLE",
          boundary: null,
          hasMissingFactors: true,
          isIllustrative: true,
          factorSummary: "Pending carbon engine computation",
          legBreakdown: [],
        },
        alerts: [],
        provenance: {
          provider: "Google Routes API v2",
          state: "LIVE",
          fetchedAt,
          sourceUrl: "https://developers.google.com/maps/documentation/routes",
          note:
            trafficDelayMin > 0
              ? `Includes +${trafficDelayMin} min live traffic delay vs free-flow.`
              : undefined,
        },
      };
    });

    routeCache.set(cacheKey, { journeys, expiresAt: Date.now() + FIVE_MIN_MS });
    return { ok: true, journeys, cached: false };
  } catch (err) {
    return {
      ok: false,
      journeys: [],
      error: err instanceof Error ? err.message : "Google Routes request failed",
    };
  }
}
