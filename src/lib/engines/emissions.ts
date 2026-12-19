import type {
  EmissionsFactor,
  JourneyEmissions,
  JourneyLeg,
  TransportMode,
} from "@/lib/types/mobility";

/**
 * Deterministic emissions calculation engine.
 * Every factor shares a consistent WELL_TO_WHEEL boundary so electric buses
 * and metro rail NEVER masquerade as zero-emission.
 * Factors are explicitly flagged `isIllustrative: true` where sourced from
 * general urban India published ranges rather than operator-specific telemetry.
 */
export const DEFAULT_EMISSIONS_FACTORS: Record<TransportMode, EmissionsFactor> = {
  WALK: {
    id: "walk-zero-direct",
    mode: "WALK",
    vehicleType: "Pedestrian",
    fuelOrEnergy: "Human powered",
    occupancyAssumed: 1,
    kgCo2ePerPassengerKm: 0,
    unit: "kgCO2e/pkm",
    source: "Direct operational energy baseline",
    publicationYear: 2024,
    geography: "Global",
    boundary: "WELL_TO_WHEEL",
    isIllustrative: false,
    note: "Zero direct fuel or grid electricity emissions.",
  },
  BIKE: {
    id: "cycle-zero-direct",
    mode: "BIKE",
    vehicleType: "Non-motorised bicycle",
    fuelOrEnergy: "Human powered",
    occupancyAssumed: 1,
    kgCo2ePerPassengerKm: 0,
    unit: "kgCO2e/pkm",
    source: "Direct operational energy baseline",
    publicationYear: 2024,
    geography: "Global",
    boundary: "WELL_TO_WHEEL",
    isIllustrative: false,
  },
  BUS: {
    id: "india-city-bus-typical",
    mode: "BUS",
    vehicleType: "City bus (diesel/CNG mix)",
    fuelOrEnergy: "Diesel / CNG",
    occupancyAssumed: 30,
    capacityAssumed: 50,
    kgCo2ePerPassengerKm: 0.032,
    unit: "kgCO2e/pkm",
    source: "Illustrative urban India range (awaiting operator fuel mix)",
    publicationYear: 2024,
    geography: "India (urban)",
    boundary: "WELL_TO_WHEEL",
    isIllustrative: true,
    note: "Scales inversely with passenger occupancy.",
  },
  ELECTRIC_BUS: {
    id: "india-ebus-grid",
    mode: "ELECTRIC_BUS",
    vehicleType: "Verified electric city bus",
    fuelOrEnergy: "Grid electricity (India)",
    occupancyAssumed: 30,
    capacityAssumed: 45,
    kgCo2ePerPassengerKm: 0.022,
    unit: "kgCO2e/pkm",
    source: "Illustrative grid-adjusted e-bus scenario (non-zero)",
    publicationYear: 2024,
    geography: "India (grid average)",
    boundary: "WELL_TO_WHEEL",
    isIllustrative: true,
    note: "Includes upstream power-generation emissions; used only when vehicle type is verified.",
  },
  BRT: {
    id: "india-brt-typical",
    mode: "BRT",
    vehicleType: "BRT corridor bus",
    fuelOrEnergy: "Diesel / CNG",
    occupancyAssumed: 38,
    capacityAssumed: 60,
    kgCo2ePerPassengerKm: 0.026,
    unit: "kgCO2e/pkm",
    source: "Illustrative urban corridor scenario",
    publicationYear: 2024,
    geography: "India (urban)",
    boundary: "WELL_TO_WHEEL",
    isIllustrative: true,
  },
  METRO: {
    id: "india-metro-grid",
    mode: "METRO",
    vehicleType: "Urban electric metro rail",
    fuelOrEnergy: "Grid electricity (India)",
    occupancyAssumed: 180,
    kgCo2ePerPassengerKm: 0.018,
    unit: "kgCO2e/pkm",
    source: "Illustrative grid-adjusted metro scenario (non-zero)",
    publicationYear: 2024,
    geography: "India (grid average)",
    boundary: "WELL_TO_WHEEL",
    isIllustrative: true,
    note: "Accounts for upstream electricity generation emissions.",
  },
  SUBURBAN_RAIL: {
    id: "india-suburban-rail",
    mode: "SUBURBAN_RAIL",
    vehicleType: "Suburban EMU rail",
    fuelOrEnergy: "Grid electricity (India)",
    occupancyAssumed: 300,
    kgCo2ePerPassengerKm: 0.014,
    unit: "kgCO2e/pkm",
    source: "Illustrative high-occupancy rail scenario",
    publicationYear: 2024,
    geography: "India (grid average)",
    boundary: "WELL_TO_WHEEL",
    isIllustrative: true,
  },
  TRAIN: {
    id: "india-rail-general",
    mode: "TRAIN",
    vehicleType: "Passenger rail",
    fuelOrEnergy: "Electric / Diesel traction mix",
    occupancyAssumed: 250,
    kgCo2ePerPassengerKm: 0.021,
    unit: "kgCO2e/pkm",
    source: "Illustrative rail scenario",
    publicationYear: 2024,
    geography: "India",
    boundary: "WELL_TO_WHEEL",
    isIllustrative: true,
  },
  MONORAIL: {
    id: "india-monorail",
    mode: "MONORAIL",
    vehicleType: "Electric monorail",
    fuelOrEnergy: "Grid electricity (India)",
    occupancyAssumed: 110,
    kgCo2ePerPassengerKm: 0.024,
    unit: "kgCO2e/pkm",
    source: "Illustrative grid-adjusted monorail scenario",
    publicationYear: 2024,
    geography: "India (grid average)",
    boundary: "WELL_TO_WHEEL",
    isIllustrative: true,
  },
  CAR: {
    id: "india-private-car-petrol",
    mode: "CAR",
    vehicleType: "Private petrol hatchback/sedan",
    fuelOrEnergy: "Petrol",
    occupancyAssumed: 1.5,
    capacityAssumed: 5,
    kgCo2ePerPassengerKm: 0.145,
    unit: "kgCO2e/pkm",
    source: "Illustrative WTW petrol car scenario (~2.78 kg CO₂e/L well-to-wheel)",
    publicationYear: 2024,
    geography: "India (urban)",
    boundary: "WELL_TO_WHEEL",
    isIllustrative: true,
  },
  TWO_WHEELER: {
    id: "india-two-wheeler",
    mode: "TWO_WHEELER",
    vehicleType: "Petrol motorcycle / scooter",
    fuelOrEnergy: "Petrol",
    occupancyAssumed: 1.1,
    capacityAssumed: 2,
    kgCo2ePerPassengerKm: 0.056,
    unit: "kgCO2e/pkm",
    source: "Illustrative petrol two-wheeler scenario",
    publicationYear: 2024,
    geography: "India (urban)",
    boundary: "WELL_TO_WHEEL",
    isIllustrative: true,
  },
  AUTO_RICKSHAW: {
    id: "india-auto-rickshaw",
    mode: "AUTO_RICKSHAW",
    vehicleType: "Three-wheeler auto-rickshaw",
    fuelOrEnergy: "CNG / Petrol mix",
    occupancyAssumed: 1.6,
    capacityAssumed: 3,
    kgCo2ePerPassengerKm: 0.068,
    unit: "kgCO2e/pkm",
    source: "Illustrative urban auto scenario",
    publicationYear: 2024,
    geography: "India (urban)",
    boundary: "WELL_TO_WHEEL",
    isIllustrative: true,
  },
};

// Well-to-wheel fuel emission factors (kg CO2e per litre) — illustrative ranges
export const FUEL_WTW_KG_PER_LITRE = {
  petrol: 2.78,
  diesel: 3.16,
};

export interface EmissionsCalcOptions {
  busOccupancy?: number;
  busFuelType?: "mixed" | "diesel" | "cng" | "electric";
  carMileageKmPerL?: number;
  carFuelType?: "petrol" | "diesel";
  carOccupancy?: number;
  twoWheelerMileageKmPerL?: number;
}

export function getAdjustedFactorKgPerPkm(
  mode: TransportMode,
  opts: EmissionsCalcOptions = {}
): number {
  const base = DEFAULT_EMISSIONS_FACTORS[mode];
  if (mode === "WALK" || mode === "BIKE") return 0;

  if (mode === "CAR" && opts.carMileageKmPerL && opts.carMileageKmPerL > 0) {
    const fuelKg =
      FUEL_WTW_KG_PER_LITRE[opts.carFuelType ?? "petrol"] ??
      FUEL_WTW_KG_PER_LITRE.petrol;
    const occ = Math.max(1, opts.carOccupancy ?? base.occupancyAssumed);
    return fuelKg / opts.carMileageKmPerL / occ;
  }

  if (
    mode === "TWO_WHEELER" &&
    opts.twoWheelerMileageKmPerL &&
    opts.twoWheelerMileageKmPerL > 0
  ) {
    return FUEL_WTW_KG_PER_LITRE.petrol / opts.twoWheelerMileageKmPerL / 1.1;
  }

  if (mode === "BUS" || mode === "BRT") {
    const busOcc = Math.max(1, opts.busOccupancy ?? base.occupancyAssumed);
    let vehKgPerKm = base.kgCo2ePerPassengerKm * base.occupancyAssumed;
    if (opts.busFuelType === "diesel") vehKgPerKm = 1.05;
    if (opts.busFuelType === "cng") vehKgPerKm = 0.84;
    if (opts.busFuelType === "electric") vehKgPerKm = 0.66; // India grid-adjusted
    return vehKgPerKm / busOcc;
  }

  if (mode === "ELECTRIC_BUS") {
    const busOcc = Math.max(1, opts.busOccupancy ?? base.occupancyAssumed);
    const vehKgPerKm = base.kgCo2ePerPassengerKm * base.occupancyAssumed;
    return vehKgPerKm / busOcc;
  }

  return base.kgCo2ePerPassengerKm;
}

export function computeJourneyEmissions(
  legs: JourneyLeg[],
  opts: EmissionsCalcOptions = {}
): JourneyEmissions {
  if (legs.length === 0) {
    return {
      kgCo2ePerPassenger: null,
      state: "UNAVAILABLE",
      boundary: null,
      hasMissingFactors: true,
      isIllustrative: true,
      factorSummary: "No legs available for calculation",
      legBreakdown: [],
    };
  }

  let total = 0;
  let hasMissing = false;
  let isIllustrative = false;
  const breakdown: JourneyEmissions["legBreakdown"] = [];

  for (const leg of legs) {
    const factor = DEFAULT_EMISSIONS_FACTORS[leg.mode];
    const distKm =
      typeof leg.distanceM === "number" && leg.distanceM >= 0
        ? leg.distanceM / 1000
        : null;

    if (!factor || (distKm === null && leg.mode !== "WALK" && leg.mode !== "BIKE")) {
      hasMissing = true;
      breakdown.push({
        legIndex: leg.index,
        mode: leg.mode,
        distanceKm: distKm,
        kgCo2ePerPassenger: null,
        factorId: factor?.id ?? null,
      });
      continue;
    }

    if (factor.isIllustrative) isIllustrative = true;
    const perPkm = getAdjustedFactorKgPerPkm(leg.mode, opts);
    const legKg = (distKm ?? 0) * perPkm;
    total += legKg;

    breakdown.push({
      legIndex: leg.index,
      mode: leg.mode,
      distanceKm: distKm !== null ? Number(distKm.toFixed(2)) : null,
      kgCo2ePerPassenger: Number(legKg.toFixed(3)),
      factorId: factor.id,
    });
  }

  if (hasMissing && total === 0 && legs.every((l) => l.mode !== "WALK" && l.mode !== "BIKE")) {
    return {
      kgCo2ePerPassenger: null,
      state: "UNAVAILABLE",
      boundary: "WELL_TO_WHEEL",
      hasMissingFactors: true,
      isIllustrative: true,
      factorSummary: "Missing distance data for one or more transit legs",
      legBreakdown: breakdown,
      note: "Emissions unavailable because leg distance could not be verified.",
    };
  }

  return {
    kgCo2ePerPassenger: Number(total.toFixed(3)),
    state: legs.every((l) => l.mode === "WALK" || l.mode === "BIKE")
      ? "ESTIMATED"
      : "ESTIMATED",
    boundary: "WELL_TO_WHEEL",
    hasMissingFactors: hasMissing,
    isIllustrative,
    factorSummary: isIllustrative
      ? "WELL_TO_WHEEL illustrative India urban factors"
      : "Direct zero-emission human-powered travel",
    legBreakdown: breakdown,
    note: hasMissing
      ? "Partial estimate: one or more legs lacked verified distance."
      : undefined,
  };
}

export function computeCounterfactualBusVsCars(params: {
  busPassengers: number;
  carOccupancy: number;
}) {
  const safePassengers = Math.max(1, params.busPassengers);
  const safeOccupancy = Math.max(1, params.carOccupancy);
  const equivalentCarJourneys = safePassengers / safeOccupancy;
  return {
    busPassengers: safePassengers,
    carOccupancy: safeOccupancy,
    equivalentCarJourneys: Number(equivalentCarJourneys.toFixed(1)),
  };
}

export function computeCommunityWhatIf(params: {
  commuters: number;
  tripDistanceKm: number;
  busOccupancy: number;
  carOccupancy: number;
  carMileageKmPerL: number;
  fuelPriceInrPerL: number;
  fuelType: "petrol" | "diesel";
  extraTransitMin: number;
  busFuelType?: "mixed" | "diesel" | "cng" | "electric";
}) {
  const safeCommuters = Math.max(1, params.commuters);
  const safeCarOcc = Math.max(1, params.carOccupancy);
  const safeBusOcc = Math.max(1, params.busOccupancy);
  const dist = Math.max(0.5, params.tripDistanceKm);

  const carJourneys = safeCommuters / safeCarOcc;
  const busesNeeded = Math.ceil(safeCommuters / safeBusOcc);

  const busPerPkm = getAdjustedFactorKgPerPkm("BUS", {
    busOccupancy: safeBusOcc,
    busFuelType: params.busFuelType ?? "mixed",
  });
  const carPerPkm = getAdjustedFactorKgPerPkm("CAR", {
    carMileageKmPerL: params.carMileageKmPerL,
    carFuelType: params.fuelType,
    carOccupancy: safeCarOcc,
  });

  const busTotalKg = safeCommuters * dist * busPerPkm;
  const carTotalKg = safeCommuters * dist * carPerPkm;
  const co2SavedKg = Math.max(0, carTotalKg - busTotalKg);

  const fuelLitresAvoided = carJourneys * (dist / Math.max(1, params.carMileageKmPerL));
  const fuelSavingsInr = fuelLitresAvoided * Math.max(0, params.fuelPriceInrPerL);

  const sensitivity = [12, 24, 30, 42, 50].map((occ) => {
    const pkm = getAdjustedFactorKgPerPkm("BUS", {
      busOccupancy: occ,
      busFuelType: params.busFuelType ?? "mixed",
    });
    const bKg = safeCommuters * dist * pkm;
    return {
      occupancy: occ,
      busesNeeded: Math.ceil(safeCommuters / occ),
      co2SavedKg: Number(Math.max(0, carTotalKg - bKg).toFixed(1)),
      busTotalKg: Number(bKg.toFixed(1)),
    };
  });

  return {
    commuters: safeCommuters,
    equivalentCarJourneys: Number(carJourneys.toFixed(1)),
    busesNeeded,
    busTotalKg: Number(busTotalKg.toFixed(1)),
    carTotalKg: Number(carTotalKg.toFixed(1)),
    co2SavedKg: Number(co2SavedKg.toFixed(1)),
    fuelLitresAvoided: Number(fuelLitresAvoided.toFixed(1)),
    fuelSavingsInr: Number(fuelSavingsInr.toFixed(0)),
    avgTimeDeltaMin: params.extraTransitMin,
    sensitivity,
  };
}
