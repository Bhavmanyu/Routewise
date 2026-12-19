export interface DemoJourneyRow {
  id: string;
  title: string;
  modes: string[];
  providerLabel: string;
  durationMin: number;
  fareInr: number | null;
  fareState: string;
  co2Kg: number | null;
  transfers: number;
  walkMin: number;
  walkM: number;
  distanceKm: number | null;
  categoryTags: string[];
  explanation?: string;
}

export interface DemoData {
  corridor: {
    city: string;
    from: string;
    to: string;
    capturedAt: string;
  };
  health: {
    totalSystems: number;
    liveSystems: number;
    gtfsFeeds: number;
  };
  liveRadar: {
    city: string;
    busCount: number;
    feedAgeSeconds: number | null;
    feedIsStale: boolean;
  };
  journeys: DemoJourneyRow[];
  busVsCars: {
    busPassengers: number;
    carOccupancy: number;
    tripDistanceKm: number;
    carMileageKmPerL: number;
    fuelPriceInrPerL: number;
    equivalentCarJourneys: number;
    singleBusKg: number;
    singleCarsKg: number;
    co2DeltaKg: number;
    fuelDeltaInr: number;
  };
  community100: {
    commuters: number;
    equivalentCarJourneys: number;
    busesNeeded: number;
    co2SavedKg: number;
    fuelSavingsInr: number;
  };
  clips: {
    overviewSec: number;
    plannerSec: number;
    liveSec: number;
    impactSec: number;
    prioritiesSec: number;
  };
}

export interface TimingsData {
  totalDurationSec: number;
  totalFrames: number;
  fps: number;
  sceneStarts: {
    s1: number;
    s2: number;
    s3: number;
    s4: number;
    s5: number;
    s6: number;
  };
  sceneDurations: {
    s1: number;
    s2: number;
    s3: number;
    s4: number;
    s5: number;
    s6: number;
  };
  subtitles: Array<{
    id: string;
    startSec: number;
    endSec: number;
    text: string;
  }>;
  voiceReady: boolean;
}
