import type { FareComponent, JourneyFare, TransportMode } from "@/lib/types/mobility";

/**
 * Deterministic fare engine.
 * CRITICAL RULE: Never substitute ₹0 for missing or unavailable fares.
 * If ANY paid segment in a multimodal trip lacks a fare, total is `null`
 * and `complete` is `false`.
 */
export function computePrivateFuelCost(params: {
  mode?: Extract<TransportMode, "CAR" | "TWO_WHEELER">;
  distanceKm: number | null;
  mileageKmPerL: number;
  fuelPricePerL: number;
  occupancy: number;
  fuelType: "petrol" | "diesel";
}): JourneyFare {
  const mode = params.mode ?? "CAR";
  if (
    params.distanceKm === null ||
    params.distanceKm <= 0 ||
    params.mileageKmPerL <= 0 ||
    params.fuelPricePerL <= 0 ||
    params.occupancy <= 0
  ) {
    return {
      total: null,
      perPassenger: null,
      currency: "INR",
      state: "UNAVAILABLE",
      complete: false,
      source: "User-configurable fuel formula",
      breakdown: [],
      note: "Missing valid distance, vehicle mileage, or fuel price.",
    };
  }

  const total = (params.distanceKm / params.mileageKmPerL) * params.fuelPricePerL;
  const occ = mode === "TWO_WHEELER" ? Math.max(1, Math.min(2, params.occupancy)) : params.occupancy;
  const perPassenger = total / occ;

  return {
    total: Number(total.toFixed(2)),
    perPassenger: Number(perPassenger.toFixed(2)),
    currency: "INR",
    state: "USER-INPUT",
    complete: true,
    source: `Fuel formula (${params.fuelType}, ₹${params.fuelPricePerL}/L, ${params.mileageKmPerL} km/L)`,
    breakdown: [
      {
        label: `${mode === "TWO_WHEELER" ? "Two-wheeler" : "Car"} ${params.fuelType} fuel`,
        mode,
        amount: Number(total.toFixed(2)),
        currency: "INR",
        state: "USER-INPUT",
        source: "User-configurable formula (excludes parking, tolls, wear)",
      },
    ],
    note: "Fuel spend only; excludes parking, tolls, depreciation and insurance.",
  };
}

export function computeAutoFareEstimate(params: {
  distanceKm: number | null;
  baseFareInr: number;
  perKmInr: number;
  baseKm?: number;
  occupancy?: number;
}): JourneyFare {
  if (params.distanceKm === null || params.distanceKm <= 0 || params.perKmInr <= 0) {
    return unavailableTransitFare("Auto-rickshaw fare settings incomplete.");
  }
  const baseKm = params.baseKm ?? 1.5;
  const extraKm = Math.max(0, params.distanceKm - baseKm);
  const total = params.baseFareInr + extraKm * params.perKmInr;
  const occ = Math.max(1, params.occupancy ?? 1);
  return {
    total: Number(total.toFixed(0)),
    perPassenger: Number((total / occ).toFixed(0)),
    currency: "INR",
    state: "USER-INPUT",
    complete: true,
    source: `User rate (₹${params.baseFareInr} base + ₹${params.perKmInr}/km)`,
    breakdown: [
      {
        label: "Base meter charge",
        mode: "AUTO_RICKSHAW",
        amount: params.baseFareInr,
        currency: "INR",
        state: "USER-INPUT",
        source: "User-configurable auto rate",
      },
      {
        label: `Distance charge (${extraKm.toFixed(1)} km)`,
        mode: "AUTO_RICKSHAW",
        amount: Number((extraKm * params.perKmInr).toFixed(0)),
        currency: "INR",
        state: "USER-INPUT",
        source: "User-configurable auto rate",
      },
    ],
    note: "Illustrative user-configured meter estimate; excludes waiting/night surcharges.",
  };
}

export function zeroCostActiveFare(mode: "WALK" | "BIKE"): JourneyFare {
  return {
    total: 0,
    perPassenger: 0,
    currency: "INR",
    state: "ESTIMATED",
    complete: true,
    source: mode === "WALK" ? "Walking (no fare)" : "Personal bicycle (no fare)",
    breakdown: [],
  };
}

export function aggregateMultimodalFare(components: FareComponent[]): JourneyFare {
  if (components.length === 0) {
    return unavailableTransitFare();
  }
  const hasMissing = components.some((c) => c.amount === null);
  if (hasMissing) {
    return {
      total: null,
      perPassenger: null,
      currency: "INR",
      state: "UNAVAILABLE",
      complete: false,
      source: "Incomplete multimodal fare breakdown",
      breakdown: components,
      note: "One or more paid segments lack a verified fare. Never filled with ₹0.",
    };
  }
  const total = components.reduce((s, c) => s + (c.amount ?? 0), 0);
  const worstState = components.some((c) => c.state === "USER-INPUT")
    ? "USER-INPUT"
    : components.some((c) => c.state === "ESTIMATED")
    ? "ESTIMATED"
    : "SCHEDULED";

  return {
    total: Number(total.toFixed(2)),
    perPassenger: Number(total.toFixed(2)),
    currency: components[0]?.currency ?? "INR",
    state: worstState,
    complete: true,
    source: Array.from(new Set(components.map((c) => c.source))).join(" + "),
    breakdown: components,
  };
}

export function unavailableTransitFare(note?: string): JourneyFare {
  return {
    total: null,
    perPassenger: null,
    currency: "INR",
    state: "UNAVAILABLE",
    complete: false,
    source: "No verified operator fare returned",
    breakdown: [],
    note:
      note ||
      "Fare unavailable. Complete multimodal fares are never filled with ₹0.",
  };
}
