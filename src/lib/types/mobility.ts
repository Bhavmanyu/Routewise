/**
 * Core domain types for RouteWise.
 * All external provider responses (Reclaim City, GTFS catalog, Google Routes)
 * are normalized into these provider-independent structures.
 */

export type DataFreshnessState =
  | "LIVE"
  | "SCHEDULED"
  | "ESTIMATED"
  | "USER-INPUT"
  | "UNAVAILABLE";

export type TransportMode =
  | "WALK"
  | "BIKE"
  | "BUS"
  | "ELECTRIC_BUS"
  | "BRT"
  | "METRO"
  | "SUBURBAN_RAIL"
  | "TRAIN"
  | "MONORAIL"
  | "CAR"
  | "TWO_WHEELER"
  | "AUTO_RICKSHAW";

export type PriorityPreset = "BALANCED" | "FASTEST" | "CHEAPEST" | "GREENEST";

export type RecommendationCategory =
  | "FASTEST"
  | "CHEAPEST"
  | "GREENEST"
  | "BEST_BALANCED";

export interface GeoPoint {
  lat: number;
  lon: number;
  name?: string;
}

export interface DataProvenance {
  provider: string;
  state: DataFreshnessState;
  fetchedAt: string; // ISO-8601
  sourceUpdatedAt?: string | null;
  licence?: string | null;
  unofficial?: boolean;
  note?: string | null;
  sourceUrl?: string | null;
}

export interface FareComponent {
  label: string;
  mode: TransportMode;
  amount: number | null;
  currency: string;
  state: DataFreshnessState;
  source: string;
  verifiedAt?: string | null;
  note?: string | null;
}

export interface JourneyFare {
  total: number | null; // Never substitute 0 for unavailable segments
  perPassenger: number | null;
  currency: string;
  state: DataFreshnessState;
  complete: boolean;
  source: string;
  lastVerifiedAt?: string | null;
  breakdown: FareComponent[];
  note?: string | null;
}

export type EmissionsBoundary = "TAILPIPE_ONLY" | "WELL_TO_WHEEL" | "LIFECYCLE";

export interface EmissionsFactor {
  id: string;
  mode: TransportMode;
  vehicleType: string;
  fuelOrEnergy: string;
  occupancyAssumed: number;
  capacityAssumed?: number;
  kgCo2ePerPassengerKm: number;
  unit: "kgCO2e/pkm";
  source: string;
  publicationYear: number;
  geography: string;
  boundary: EmissionsBoundary;
  isIllustrative: boolean;
  note?: string;
}

export interface JourneyEmissions {
  kgCo2ePerPassenger: number | null;
  state: DataFreshnessState;
  boundary: EmissionsBoundary | null;
  hasMissingFactors: boolean;
  isIllustrative: boolean;
  factorSummary: string;
  legBreakdown: Array<{
    legIndex: number;
    mode: TransportMode;
    distanceKm: number | null;
    kgCo2ePerPassenger: number | null;
    factorId: string | null;
  }>;
  note?: string | null;
}

export interface JourneyLeg {
  index: number;
  mode: TransportMode;
  role: "access" | "ride" | "change" | "egress" | "direct";
  fromName: string;
  fromStopId?: string;
  fromCoord?: GeoPoint;
  toName: string;
  toStopId?: string;
  toCoord?: GeoPoint;
  departureTime?: string | null; // HH:MM or ISO
  arrivalTime?: string | null;
  durationMin: number;
  waitMin?: number;
  distanceM: number | null;
  stopsCount?: number;
  lineNumber?: string | null;
  lineName?: string | null;
  towards?: string | null;
  everyMin?: number | null;
  otherRoutesSameStretch?: string[];
  vehicleAttributes?: {
    electricVerified?: boolean;
    acVerified?: boolean;
    serviceClass?: string | null;
  };
  encodedPolyline?: string | null;
  geometry?: Array<[number, number]>; // [lon, lat]
  deepLink?: string | null;
  dataState: DataFreshnessState;
}

export interface NormalizedJourney {
  id: string;
  fingerprint: string; // Used for cross-provider deduplication
  provider: "reclaim" | "google-routes" | "local-estimator";
  providerLabel: string;
  categoryTags: RecommendationCategory[];
  modesUsed: TransportMode[];
  summaryLabel: string;
  departureTime: string | null;
  arrivalTime: string | null;
  totalDurationMin: number;
  walkDurationMin: number;
  waitDurationMin: number;
  rideDurationMin: number;
  totalDistanceKm: number | null;
  transfers: number;
  legs: JourneyLeg[];
  fare: JourneyFare;
  emissions: JourneyEmissions;
  alerts: ServiceAlertSummary[];
  provenance: DataProvenance;
  score?: number;
  explanation?: string;
}

export interface ServiceAlertSummary {
  id?: string;
  title: string;
  severity?: "INFO" | "WARNING" | "SEVERE";
  source: string;
  updatedAt?: string | null;
}

export interface ReclaimSystem {
  id: string;
  name: string;
  city?: string;
  state: string;
  kind: "city" | "state" | string;
  map?: string;
  live_buses: boolean;
  live_arrivals: boolean;
  timetable_tools: boolean;
  planner_on_map: boolean;
  alerts: boolean;
  llms_txt?: string;
}

export interface GtfsCatalogFeed {
  id: string;
  name: string;
  state: string;
  path?: string;
  download: string;
  mirror?: string;
  map?: string;
  modes: string[];
  agencies: string[];
  routes: number;
  stops: number;
  trips: number;
  shapes?: number;
  trips_with_shape?: number;
  service_start: string;
  service_end: string;
  source: {
    name: string;
    url?: string;
    licence: string | null;
    detail?: string;
  };
  note?: string | null;
  changes?: string[];
  bytes?: number;
  sha256?: string;
  realtime?: {
    vehicle_positions?: string;
    trip_updates?: string;
    status?: string;
    service_alerts?: string;
    service_alerts_status?: string;
  } | null;
}

export interface CityCoverageRecord {
  slug: string;
  name: string;
  state: string;
  center: GeoPoint;
  defaultZoom: number;
  reclaimSystemId: string | null;
  fallbackStateLiveSystemId?: string | null;
  tagline: string;
  sampleOdPairs: Array<{ from: string; to: string; label: string }>;
  capabilities: {
    busNetwork: boolean;
    busScheduleState: DataFreshnessState;
    metro: boolean;
    metroScheduleState: DataFreshnessState;
    suburbanRail: boolean;
    liveBusPositions: boolean;
    liveArrivals: boolean;
    serviceAlerts: boolean;
    fareSourceState: DataFreshnessState;
    fareNote: string;
  };
  licenceWarnings: string[];
  matchedSystems: ReclaimSystem[];
  matchedFeeds: GtfsCatalogFeed[];
  catalogGeneratedAt: string | null;
  lastCheckedAt: string;
  totalRoutes: number;
  totalStops: number;
  totalTrips: number;
}

export interface LiveBusVehicle {
  busId: string;
  route?: string | null;
  routeId?: string | null;
  tripId?: string | null;
  lat: number;
  lon: number;
  bearing?: number | null;
  fixAgeSeconds: number;
  status?: string | null;
  serviceClass?: string | null;
  electricVerified: boolean;
  isStale: boolean;
  mapLink?: string | null;
}

export interface UserCommutePreferences {
  maxWalkMin: number;
  maxTransfers: number;
  allowedModes: TransportMode[];
  accessibleOnly: boolean;
  weights: {
    time: number; // 0..100
    cost: number; // 0..100
    environment: number; // 0..100
  };
  privateVehicle: {
    carMileageKmPerL: number;
    fuelPriceInrPerL: number;
    fuelType: "petrol" | "diesel";
    carOccupancy: number;
    twoWheelerMileageKmPerL: number;
  };
}
