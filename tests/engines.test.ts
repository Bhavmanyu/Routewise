import assert from "node:assert/strict";
import { test } from "node:test";
import {
  aggregateMultimodalFare,
  computePrivateFuelCost,
  unavailableTransitFare,
} from "../src/lib/engines/fare";
import {
  computeCommunityWhatIf,
  computeCounterfactualBusVsCars,
  computeJourneyEmissions,
} from "../src/lib/engines/emissions";
import {
  deduplicateJourneys,
  PRIORITY_WEIGHTS,
  rankJourneysByWeights,
} from "../src/lib/engines/recommendations";
import { decodeEncodedPolyline, haversineDistanceKm } from "../src/lib/utils/polyline";
import type { NormalizedJourney } from "../src/lib/types/mobility";

test("private fuel formula calculates total and per-passenger accurately", () => {
  const res = computePrivateFuelCost({
    distanceKm: 15,
    mileageKmPerL: 15,
    fuelPricePerL: 105,
    occupancy: 1.5,
    fuelType: "petrol",
  });
  assert.equal(res.total, 105);
  assert.equal(res.perPassenger, 70);
  assert.equal(res.complete, true);
  assert.equal(res.state, "USER-INPUT");
});

test("multimodal fare aggregation NEVER substitutes 0 for missing segments", () => {
  const res = aggregateMultimodalFare([
    { label: "Metro", mode: "METRO", amount: 30, currency: "INR", state: "SCHEDULED", source: "table" },
    { label: "Bus", mode: "BUS", amount: null, currency: "INR", state: "UNAVAILABLE", source: "missing" },
  ]);
  assert.equal(res.total, null);
  assert.equal(res.complete, false);
  assert.equal(res.state, "UNAVAILABLE");
});

test("electric bus and metro NEVER claim zero WELL_TO_WHEEL emissions", () => {
  const metro = computeJourneyEmissions([
    {
      index: 0,
      mode: "METRO",
      role: "ride",
      fromName: "A",
      toName: "B",
      durationMin: 20,
      distanceM: 10000,
      dataState: "SCHEDULED",
    },
  ]);
  assert.ok((metro.kgCo2ePerPassenger ?? 0) > 0);
  assert.equal(metro.boundary, "WELL_TO_WHEEL");
});

test("bus vs cars counterfactual matches example (30 pax / 1.5 = 20 cars)", () => {
  const res = computeCounterfactualBusVsCars({ busPassengers: 30, carOccupancy: 1.5 });
  assert.equal(res.equivalentCarJourneys, 20);
});

test("community what-if produces occupancy sensitivity curve", () => {
  const res = computeCommunityWhatIf({
    commuters: 100,
    tripDistanceKm: 10,
    busOccupancy: 30,
    carOccupancy: 1.5,
    carMileageKmPerL: 15,
    fuelPriceInrPerL: 100,
    fuelType: "petrol",
    extraTransitMin: 8,
  });
  assert.equal(res.busesNeeded, 4);
  assert.ok(res.co2SavedKg > 0);
  assert.equal(res.sensitivity.length, 5);
});

test("deduplication prefers entry with complete fare", () => {
  const base: NormalizedJourney = {
    id: "r1",
    fingerprint: "BUS:500-D:A:B",
    provider: "reclaim",
    providerLabel: "Reclaim",
    categoryTags: [],
    modesUsed: ["BUS"],
    summaryLabel: "500-D",
    departureTime: "09:00",
    arrivalTime: "09:30",
    totalDurationMin: 30,
    walkDurationMin: 4,
    waitDurationMin: 2,
    rideDurationMin: 24,
    totalDistanceKm: 10,
    transfers: 0,
    legs: [],
    fare: unavailableTransitFare(),
    emissions: {
      kgCo2ePerPassenger: 0.32,
      state: "ESTIMATED",
      boundary: "WELL_TO_WHEEL",
      hasMissingFactors: false,
      isIllustrative: true,
      factorSummary: "test",
      legBreakdown: [],
    },
    alerts: [],
    provenance: { provider: "Reclaim", state: "SCHEDULED", fetchedAt: "2026-01-01T00:00:00Z" },
  };
  const priced: NormalizedJourney = {
    ...base,
    id: "g1",
    provider: "google-routes",
    fare: { ...base.fare, total: 25, perPassenger: 25, complete: true, state: "SCHEDULED" },
  };
  const deduped = deduplicateJourneys([base, priced]);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].id, "g1");
});

test("ranking updates tags dynamically when priorities change", () => {
  const fastCar: NormalizedJourney = {
    id: "car",
    fingerprint: "direct:CAR",
    provider: "local-estimator",
    providerLabel: "OSRM",
    categoryTags: [],
    modesUsed: ["CAR"],
    summaryLabel: "Car",
    departureTime: null,
    arrivalTime: null,
    totalDurationMin: 20,
    walkDurationMin: 0,
    waitDurationMin: 0,
    rideDurationMin: 20,
    totalDistanceKm: 10,
    transfers: 0,
    legs: [],
    fare: computePrivateFuelCost({ distanceKm: 10, mileageKmPerL: 15, fuelPricePerL: 105, occupancy: 1, fuelType: "petrol" }),
    emissions: { kgCo2ePerPassenger: 1.85, state: "ESTIMATED", boundary: "WELL_TO_WHEEL", hasMissingFactors: false, isIllustrative: true, factorSummary: "test", legBreakdown: [] },
    alerts: [],
    provenance: { provider: "OSRM", state: "ESTIMATED", fetchedAt: "2026-01-01T00:00:00Z" },
  };
  const greenBus: NormalizedJourney = {
    ...fastCar,
    id: "bus",
    fingerprint: "BUS:1",
    modesUsed: ["BUS"],
    totalDurationMin: 35,
    fare: { total: 20, perPassenger: 20, currency: "INR", state: "SCHEDULED", complete: true, source: "table", breakdown: [] },
    emissions: { ...fastCar.emissions, kgCo2ePerPassenger: 0.32 },
  };

  const fastestOrder = rankJourneysByWeights([fastCar, greenBus], PRIORITY_WEIGHTS.FASTEST);
  assert.equal(fastestOrder[0].id, "car");
  assert.ok(fastestOrder[0].categoryTags.includes("FASTEST"));

  const greenestOrder = rankJourneysByWeights([fastCar, greenBus], PRIORITY_WEIGHTS.GREENEST);
  assert.equal(greenestOrder[0].id, "bus");
  assert.ok(greenestOrder[0].categoryTags.includes("GREENEST"));
  assert.ok(greenestOrder[0].categoryTags.includes("CHEAPEST"));
  assert.ok(greenestOrder[0].explanation?.includes("lower estimated CO₂e/pax"));
});

test("polyline decoder decodes standard Google sample correctly", () => {
  const pts = decodeEncodedPolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@");
  assert.equal(pts.length, 3);
  assert.ok(Math.abs(pts[0][1] - 38.5) < 1e-4);
  assert.ok(Math.abs(pts[0][0] - -120.2) < 1e-4);
});

test("haversine calculates Bengaluru Majestic to Silk Board (~8.5 km)", () => {
  const km = haversineDistanceKm(
    { lat: 12.97764, lon: 77.57286 },
    { lat: 12.91734, lon: 77.62263 }
  );
  assert.ok(km > 7.5 && km < 9.5);
});
