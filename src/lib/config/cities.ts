import type { GeoPoint } from "@/lib/types/mobility";

export interface SeedCityDefinition {
  slug: string;
  name: string;
  state: string;
  center: GeoPoint;
  defaultZoom: number;
  reclaimSystemId: string;
  fallbackStateLiveSystemId?: string;
  feedMatchPrefixes: string[];
  tagline: string;
  fareNote: string;
  sampleOdPairs: Array<{ from: string; to: string; label: string }>;
}

/**
 * Priority launch cities evaluated dynamically against live Reclaim City
 * `/transit/v1/systems` and `maps.reclaim.city/gtfs/feeds.json`.
 * Additional cities are discovered dynamically — nothing is restricted to this list.
 */
export const SEED_CITIES: SeedCityDefinition[] = [
  {
    slug: "bengaluru",
    name: "Bengaluru",
    state: "Karnataka",
    center: { lat: 12.9716, lon: 77.5946 },
    defaultZoom: 12,
    reclaimSystemId: "bengaluru",
    feedMatchPrefixes: ["bengaluru"],
    tagline: "BMTC live GPS buses, Namma Metro schedules, traffic speeds & alerts.",
    fareNote:
      "Bus fares unavailable via Reclaim API; Google Routes returns complete transit fares where available in Stage 4.",
    sampleOdPairs: [
      { from: "Majestic", to: "Silk Board", label: "Majestic → Silk Board" },
      { from: "Indiranagar", to: "Electronic City", label: "Indiranagar → E-City" },
    ],
  },
  {
    slug: "delhi",
    name: "Delhi",
    state: "Delhi",
    center: { lat: 28.6139, lon: 77.209 },
    defaultZoom: 11.2,
    reclaimSystemId: "delhi",
    feedMatchPrefixes: ["delhi"],
    tagline: "DTC & cluster live bus tracking, DMRC Metro, RRTS & suburban rail.",
    fareNote:
      "Token metro fare tables exist in static GTFS; real-time bus fare calculation pending verified operator integration.",
    sampleOdPairs: [
      { from: "Connaught Place", to: "Saket", label: "CP → Saket" },
      { from: "Kashmere Gate", to: "Noida Sector 18", label: "Kashmere Gate → Noida" },
    ],
  },
  {
    slug: "mumbai",
    name: "Mumbai",
    state: "Maharashtra",
    center: { lat: 19.076, lon: 72.8777 },
    defaultZoom: 11.5,
    reclaimSystemId: "mumbai",
    feedMatchPrefixes: ["mumbai"],
    tagline: "BEST/TMT/KDMT/VVMT live buses, Metro Lines 1–7 & suburban rail.",
    fareNote:
      "Suburban rail & Metro token fares published in source feeds; complete door-to-door fares require Stage 4 or verified tables.",
    sampleOdPairs: [
      { from: "Dadar", to: "Bandra Kurla Complex", label: "Dadar → BKC" },
      { from: "Andheri", to: "Churchgate", label: "Andheri → Churchgate" },
    ],
  },
  {
    slug: "pune",
    name: "Pune",
    state: "Maharashtra",
    center: { lat: 18.5204, lon: 73.8567 },
    defaultZoom: 12,
    reclaimSystemId: "pune",
    feedMatchPrefixes: ["pune"],
    tagline: "PMPML buses (MIT-0 GTFS) & Maha Metro / PMRDA Line 3 schedules.",
    fareNote:
      "GTFS catalog lists realtime as null for static feed while transit API reports live buses; live freshness checked per request.",
    sampleOdPairs: [
      { from: "Swargate", to: "Hinjewadi", label: "Swargate → Hinjewadi" },
      { from: "Shivajinagar", to: "Viman Nagar", label: "Shivajinagar → Viman Nagar" },
    ],
  },
  {
    slug: "indore",
    name: "Indore",
    state: "Madhya Pradesh",
    center: { lat: 22.7196, lon: 75.8577 },
    defaultZoom: 12.2,
    reclaimSystemId: "indore",
    fallbackStateLiveSystemId: "mprtc",
    feedMatchPrefixes: ["indore"],
    tagline: "AICTSL city bus schedules & Indore Metro candidate GTFS feeds.",
    fareNote:
      "Unofficial community-compiled bus schedule (Chalo scheduler, licence unspecified). No live arrival endpoint advertised.",
    sampleOdPairs: [
      { from: "Rajwada Circle", to: "Vijay Nagar", label: "Rajwada → Vijay Nagar" },
      { from: "Palasia", to: "Bhawarkua", label: "Palasia → Bhawarkua" },
    ],
  },
  {
    slug: "bhopal",
    name: "Bhopal",
    state: "Madhya Pradesh",
    center: { lat: 23.2599, lon: 77.4126 },
    defaultZoom: 12,
    reclaimSystemId: "bhopal",
    fallbackStateLiveSystemId: "mprtc",
    feedMatchPrefixes: ["bhopal"],
    tagline: "BCLL city bus schedules & Bhopal Metro candidate GTFS feeds.",
    fareNote:
      "Unofficial community-compiled bus schedule (Chalo scheduler, licence unspecified). No live arrival endpoint advertised.",
    sampleOdPairs: [
      { from: "MP Nagar", to: "Habibganj", label: "MP Nagar → Rani Kamlapati" },
      { from: "New Market", to: "Bairagarh", label: "New Market → Bairagarh" },
    ],
  },
];

export const DEFAULT_CITY_SLUG = "bengaluru";
