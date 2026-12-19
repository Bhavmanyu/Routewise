import type {
  NormalizedJourney,
  PriorityPreset,
  RecommendationCategory,
} from "@/lib/types/mobility";

export const PRIORITY_WEIGHTS: Record<
  PriorityPreset,
  { time: number; cost: number; environment: number }
> = {
  BALANCED: { time: 40, cost: 30, environment: 30 },
  FASTEST: { time: 80, cost: 10, environment: 10 },
  CHEAPEST: { time: 15, cost: 75, environment: 10 },
  GREENEST: { time: 15, cost: 15, environment: 70 },
};

/**
 * Deduplicates cross-provider journeys sharing the same mode-line-stop fingerprint,
 * preferring Google Routes when it carries a complete fare or live ETA, or Reclaim
 * when verified live transit stop geometry exists.
 */
export function deduplicateJourneys(
  journeys: NormalizedJourney[]
): NormalizedJourney[] {
  const byKey = new Map<string, NormalizedJourney>();
  for (const j of journeys) {
    const existing = byKey.get(j.fingerprint);
    if (!existing) {
      byKey.set(j.fingerprint, j);
      continue;
    }
    const existingScore =
      (existing.fare.complete ? 2 : 0) +
      (existing.provider === "google-routes" ? 1 : 0) +
      (existing.totalDistanceKm !== null ? 1 : 0);
    const nextScore =
      (j.fare.complete ? 2 : 0) +
      (j.provider === "google-routes" ? 1 : 0) +
      (j.totalDistanceKm !== null ? 1 : 0);
    if (nextScore > existingScore) {
      byKey.set(j.fingerprint, j);
    }
  }
  return Array.from(byKey.values());
}

/**
 * Deterministic multi-objective journey ranking, category assignment, and
 * plain-English comparison explanation generator.
 * Never uses an LLM; never emits percentages unless BOTH underlying metrics exist.
 */
export function rankJourneysByWeights(
  journeys: NormalizedJourney[],
  weights: { time: number; cost: number; environment: number }
): NormalizedJourney[] {
  if (journeys.length === 0) return [];

  const totalW = weights.time + weights.cost + weights.environment || 1;
  const wt = weights.time / totalW;
  const wc = weights.cost / totalW;
  const we = weights.environment / totalW;

  const durations = journeys.map((j) => j.totalDurationMin);
  const costs = journeys
    .map((j) => j.fare.perPassenger)
    .filter((v): v is number => v !== null);
  const emissions = journeys
    .map((j) => j.emissions.kgCo2ePerPassenger)
    .filter((v): v is number => v !== null);

  const norm = (val: number, min: number, max: number) =>
    max === min ? 0 : (val - min) / (max - min);

  const minD = Math.min(...durations);
  const maxD = Math.max(...durations);
  const minC = costs.length ? Math.min(...costs) : 0;
  const maxC = costs.length ? Math.max(...costs) : 0;
  const minE = emissions.length ? Math.min(...emissions) : 0;
  const maxE = emissions.length ? Math.max(...emissions) : 0;

  // Identify single best winner for each objective using real retrieved routes
  const fastest = journeys.reduce((a, b) =>
    b.totalDurationMin < a.totalDurationMin ? b : a
  );
  const cheapestPool = journeys.filter((j) => j.fare.perPassenger !== null);
  const cheapest = cheapestPool.length
    ? cheapestPool.reduce((a, b) =>
        (b.fare.perPassenger ?? Infinity) < (a.fare.perPassenger ?? Infinity)
          ? b
          : a
      )
    : null;
  const greenestPool = journeys.filter(
    (j) => j.emissions.kgCo2ePerPassenger !== null
  );
  const greenest = greenestPool.length
    ? greenestPool.reduce((a, b) =>
        (b.emissions.kgCo2ePerPassenger ?? Infinity) <
        (a.emissions.kgCo2ePerPassenger ?? Infinity)
          ? b
          : a
      )
    : null;

  const carBaseline = journeys.find((j) => j.modesUsed.includes("CAR")) ?? null;

  const scored = journeys
    .map((j) => {
      const dScore = norm(j.totalDurationMin, minD, maxD);
      // Missing fare/emissions gets neutral 0.5 penalty (never treated as ₹0 or 0 kg)
      const cScore =
        j.fare.perPassenger !== null ? norm(j.fare.perPassenger, minC, maxC) : 0.5;
      const eScore =
        j.emissions.kgCo2ePerPassenger !== null
          ? norm(j.emissions.kgCo2ePerPassenger, minE, maxE)
          : 0.5;

      const penalty = wt * dScore + wc * cScore + we * eScore;
      const tags: RecommendationCategory[] = [];
      if (j.id === fastest.id) tags.push("FASTEST");
      if (cheapest && j.id === cheapest.id) tags.push("CHEAPEST");
      if (greenest && j.id === greenest.id) tags.push("GREENEST");

      return {
        ...j,
        categoryTags: tags,
        score: Number(((1 - penalty) * 100).toFixed(1)),
        explanation: buildDeterministicExplanation(j, carBaseline),
      };
    })
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  if (scored[0]) {
    scored[0] = {
      ...scored[0],
      categoryTags: Array.from(
        new Set<RecommendationCategory>([
          "BEST_BALANCED",
          ...scored[0].categoryTags,
        ])
      ),
    };
  }

  return scored;
}

function buildDeterministicExplanation(
  journey: NormalizedJourney,
  car: NormalizedJourney | null
): string {
  const isTransit = journey.modesUsed.some((m) =>
    ["BUS", "ELECTRIC_BUS", "BRT", "METRO", "SUBURBAN_RAIL", "TRAIN", "MONORAIL"].includes(m)
  );
  if (!isTransit && journey.modesUsed.includes("CAR")) {
    return "Private car baseline using road-network distance and your configured fuel assumptions.";
  }
  if (!isTransit && (journey.modesUsed.includes("WALK") || journey.modesUsed.includes("BIKE"))) {
    return "Zero direct fuel or grid electricity emissions. Practical for shorter urban hops.";
  }
  if (!car) {
    return journey.fare.perPassenger === null
      ? "Public transport itinerary from operator schedule. Fare unavailable in source feed."
      : "Public transport option compared across retrieved alternatives.";
  }

  const parts: string[] = [];
  const timeDiff = journey.totalDurationMin - car.totalDurationMin;
  if (timeDiff > 2) {
    parts.push(`~${timeDiff} min longer than driving`);
  } else if (timeDiff < -2) {
    parts.push(`~${Math.abs(timeDiff)} min faster than driving`);
  } else {
    parts.push("similar duration to driving");
  }

  if (
    journey.fare.perPassenger !== null &&
    car.fare.perPassenger !== null &&
    car.fare.perPassenger > 0
  ) {
    const pct = Math.round(
      ((car.fare.perPassenger - journey.fare.perPassenger) /
        car.fare.perPassenger) *
        100
    );
    if (pct > 0) parts.push(`${pct}% lower estimated cost`);
  } else if (journey.fare.perPassenger === null) {
    parts.push("fare unavailable in source feed");
  }

  if (
    journey.emissions.kgCo2ePerPassenger !== null &&
    car.emissions.kgCo2ePerPassenger !== null &&
    car.emissions.kgCo2ePerPassenger > 0
  ) {
    const ePct = Math.round(
      ((car.emissions.kgCo2ePerPassenger - journey.emissions.kgCo2ePerPassenger) /
        car.emissions.kgCo2ePerPassenger) *
        100
    );
    if (ePct > 5) parts.push(`~${ePct}% lower estimated CO₂e/pax`);
  }

  return `This route is ${parts.join(", ")}.`;
}
