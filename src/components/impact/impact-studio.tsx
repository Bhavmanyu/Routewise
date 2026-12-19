"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bus, Car, Info, Users } from "lucide-react";
import { AnimatedNumber, EditorialReveal } from "@/components/motion/primitives";
import { DataStateBadge } from "@/components/ui/data-state-badge";
import {
  computeCommunityWhatIf,
  computeCounterfactualBusVsCars,
  DEFAULT_EMISSIONS_FACTORS,
  getAdjustedFactorKgPerPkm,
} from "@/lib/engines/emissions";
import { cn } from "@/lib/utils/cn";

const OCCUPANCY_PRESETS = [
  { label: "Low", value: 14 },
  { label: "Typical", value: 30 },
  { label: "High", value: 48 },
];

const COMMUTER_PRESETS = [20, 50, 100, 250];

export function ImpactStudio() {
  const [busPassengers, setBusPassengers] = useState(30);
  const [busFuelType, setBusFuelType] = useState<"mixed" | "diesel" | "cng" | "electric">("mixed");
  const [carOccupancy, setCarOccupancy] = useState(1.5);
  const [tripDistanceKm, setTripDistanceKm] = useState(12);
  const [carMileage, setCarMileage] = useState(15);
  const [fuelPrice, setFuelPrice] = useState(104);
  const [fuelType, setFuelType] = useState<"petrol" | "diesel">("petrol");
  const [commuters, setCommuters] = useState(100);
  const [extraTransitMin, setExtraTransitMin] = useState(8);

  const busVsCars = computeCounterfactualBusVsCars({
    busPassengers,
    carOccupancy,
  });

  const busSinglePkm = getAdjustedFactorKgPerPkm("BUS", {
    busOccupancy: busPassengers,
    busFuelType,
  });
  const carSinglePkm = getAdjustedFactorKgPerPkm("CAR", {
    carMileageKmPerL: carMileage,
    carFuelType: fuelType,
    carOccupancy,
  });
  const singleBusKg = busPassengers * tripDistanceKm * busSinglePkm;
  const singleCarsKg = busPassengers * tripDistanceKm * carSinglePkm;
  const singleCo2Delta = Math.max(0, singleCarsKg - singleBusKg);
  const singleFuelDelta =
    busVsCars.equivalentCarJourneys * (tripDistanceKm / carMileage) * fuelPrice;

  const community = computeCommunityWhatIf({
    commuters,
    tripDistanceKm,
    busOccupancy: busPassengers,
    carOccupancy,
    carMileageKmPerL: carMileage,
    fuelPriceInrPerL: fuelPrice,
    fuelType,
    extraTransitMin,
    busFuelType,
  });

  const maxSensSaved = Math.max(
    ...community.sensitivity.map((s) => s.co2SavedKg),
    1
  );
  const carIconCount = Math.min(48, Math.round(busVsCars.equivalentCarJourneys));

  const factors = Object.values(DEFAULT_EMISSIONS_FACTORS);

  return (
    <div className="space-y-20">
      {/* BUS VS CARS VISUALIZER */}
      <section className="grid gap-10 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <DataStateBadge state="ESTIMATED" label="Counterfactual model" />
              <DataStateBadge state="USER-INPUT" />
            </div>
            <h2 className="mt-4 text-3xl font-medium tracking-[-0.03em] text-zinc-50">
              One bus against{" "}
              <span className="font-[family-name:var(--font-serif)] italic text-emerald-300">
                many solo cars.
              </span>
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Illustrates equivalent private-vehicle journeys for a given
              passenger load — never claimed as observed cars removed from the
              road.
            </p>
          </div>

          <div className="space-y-5 border-t border-white/[0.08] pt-5">
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <label htmlFor="imp-pax" className="font-medium text-zinc-200">
                  Passengers on one bus
                </label>
                <span className="rw-tabular font-mono text-emerald-300">
                  {busPassengers} pax
                </span>
              </div>
              <input
                id="imp-pax"
                type="range"
                min={5}
                max={60}
                value={busPassengers}
                onChange={(e) => setBusPassengers(Number(e.target.value))}
                className="rw-slider rw-slider-emerald w-full"
              />
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {OCCUPANCY_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setBusPassengers(p.value)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-[11px] font-medium transition",
                      busPassengers === p.value
                        ? "border-transparent bg-zinc-100 text-zinc-950"
                        : "border-white/10 text-zinc-400 hover:text-zinc-100"
                    )}
                  >
                    {p.label} ({p.value})
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <label htmlFor="imp-car-occ" className="font-medium text-zinc-200">
                  Average car occupancy
                </label>
                <span className="rw-tabular font-mono text-amber-200">
                  {carOccupancy.toFixed(1)} / car
                </span>
              </div>
              <input
                id="imp-car-occ"
                type="range"
                min={1}
                max={4}
                step={0.1}
                value={carOccupancy}
                onChange={(e) => setCarOccupancy(Number(e.target.value))}
                className="rw-slider rw-slider-brass w-full"
              />
            </div>

            <div>
              <span className="mb-2 block text-xs font-medium text-zinc-200">
                Bus powertrain assumption
              </span>
              <div className="grid grid-cols-4 gap-1 rounded-xl border border-white/[0.08] bg-black/35 p-1">
                {(["mixed", "diesel", "cng", "electric"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setBusFuelType(t)}
                    className={cn(
                      "rounded-lg py-1.5 text-[11px] font-medium capitalize transition",
                      busFuelType === t
                        ? "bg-zinc-100 text-zinc-950"
                        : "text-zinc-400 hover:text-zinc-100"
                    )}
                  >
                    {t === "electric" ? "EV (grid)" : t}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-zinc-500">KM</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={tripDistanceKm}
                  onChange={(e) => setTripDistanceKm(Math.max(1, Number(e.target.value) || 1))}
                  className="rw-tabular w-full rounded-lg border border-white/10 bg-[#111115] px-2.5 py-2 font-mono text-xs text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-zinc-500">KM/L</span>
                <input
                  type="number"
                  min={4}
                  max={40}
                  value={carMileage}
                  onChange={(e) => setCarMileage(Math.max(1, Number(e.target.value) || 1))}
                  className="rw-tabular w-full rounded-lg border border-white/10 bg-[#111115] px-2.5 py-2 font-mono text-xs text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-zinc-500">₹/L</span>
                <input
                  type="number"
                  min={40}
                  max={250}
                  value={fuelPrice}
                  onChange={(e) => setFuelPrice(Math.max(1, Number(e.target.value) || 1))}
                  className="rw-tabular w-full rounded-lg border border-white/10 bg-[#111115] px-2.5 py-2 font-mono text-xs text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] text-zinc-500">FUEL</span>
                <select
                  value={fuelType}
                  onChange={(e) => setFuelType(e.target.value as "petrol" | "diesel")}
                  className="w-full rounded-lg border border-white/10 bg-[#111115] px-2 py-2 text-xs text-zinc-100"
                >
                  <option value="petrol">Petrol</option>
                  <option value="diesel">Diesel</option>
                </select>
              </label>
            </div>
          </div>
        </div>

        {/* Right visual lane */}
        <div className="flex flex-col justify-between space-y-6 lg:col-span-7">
          <div className="grid gap-4 border-y border-white/[0.08] py-6 sm:grid-cols-3">
            <div>
              <p className="font-mono text-[10px] tracking-[0.08em] text-zinc-500 uppercase">
                Equivalent car trips
              </p>
              <p className="rw-tabular mt-1 text-3xl font-medium tracking-tight text-zinc-50">
                <AnimatedNumber value={busVsCars.equivalentCarJourneys} decimals={1} />
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] tracking-[0.08em] text-zinc-500 uppercase">
                CO₂e delta ({tripDistanceKm} km)
              </p>
              <p className="rw-tabular mt-1 text-3xl font-medium tracking-tight text-emerald-300">
                <AnimatedNumber value={singleCo2Delta} decimals={1} suffix=" kg" />
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] tracking-[0.08em] text-zinc-500 uppercase">
                Counterfactual fuel value
              </p>
              <p className="rw-tabular mt-1 text-3xl font-medium tracking-tight text-amber-200">
                <AnimatedNumber value={singleFuelDelta} prefix="₹" decimals={0} />
              </p>
            </div>
          </div>

          {/* Animated Vehicle Equivalence Lane */}
          <div className="rw-surface rounded-3xl p-6">
            <div className="grid items-center gap-6 md:grid-cols-[150px_auto_1fr]">
              <motion.div
                layout
                className="flex flex-col items-center rounded-2xl border border-blue-400/25 bg-blue-500/[0.08] px-4 py-5 text-center"
              >
                <Bus className="h-10 w-10 text-blue-300" />
                <span className="mt-2.5 text-sm font-medium text-zinc-100">
                  1 City Bus
                </span>
                <span className="rw-tabular mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] text-blue-300">
                  <Users className="h-3 w-3" /> {busPassengers} pax
                </span>
              </motion.div>

              <span className="text-center font-mono text-[11px] tracking-[0.16em] text-zinc-600">
                VS
              </span>

              <div>
                <p className="mb-3 text-xs text-zinc-400">
                  <span className="rw-tabular font-mono text-zinc-100">
                    {busVsCars.equivalentCarJourneys}
                  </span>{" "}
                  equivalent private car journeys
                  {busVsCars.equivalentCarJourneys > 48 && " (first 48 shown)"}
                </p>
                <div className="flex min-h-[84px] flex-wrap content-start gap-1.5">
                  <AnimatePresence mode="popLayout">
                    {Array.from({ length: carIconCount }).map((_, i) => (
                      <motion.span
                        key={i}
                        initial={{ opacity: 0, scale: 0.4 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.4 }}
                        transition={{
                          duration: 0.22,
                          delay: Math.min(0.25, i * 0.008),
                        }}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/20 bg-amber-500/[0.09] text-amber-200"
                        aria-hidden="true"
                      >
                        <Car className="h-3.5 w-3.5" />
                      </motion.span>
                    ))}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-start gap-2 border-t border-white/[0.07] pt-3.5 text-[11px] leading-relaxed text-zinc-500">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <p>
                WELL_TO_WHEEL illustrative boundary: 1 {busFuelType} bus emits ~
                {singleBusKg.toFixed(1)} kg CO₂e vs. equivalent cars ~
                {singleCarsKg.toFixed(1)} kg CO₂e over {tripDistanceKm} km. EV
                bus mode includes Indian grid generation emissions (never zero).
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* WHAT-IF COMMUNITY IMPACT SIMULATOR */}
      <EditorialReveal className="border-t border-white/[0.08] pt-16">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="font-mono text-[11px] tracking-[0.14em] text-zinc-500 uppercase">
              Community What-If Simulator
            </p>
            <h2 className="mt-2 text-3xl font-medium tracking-[-0.03em] text-zinc-50 sm:text-4xl">
              What if{" "}
              <span className="font-[family-name:var(--font-serif)] italic text-emerald-300">
                <AnimatedNumber value={commuters} /> commuters
              </span>{" "}
              chose transit today?
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {COMMUTER_PRESETS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setCommuters(n)}
                className={cn(
                  "rounded-full border px-4 py-1.5 font-mono text-xs transition",
                  commuters === n
                    ? "border-transparent bg-zinc-100 font-semibold text-zinc-950"
                    : "border-white/10 text-zinc-400 hover:text-white"
                )}
              >
                {n}
              </button>
            ))}
            <input
              type="number"
              aria-label="Custom commuters"
              min={10}
              max={5000}
              value={commuters}
              onChange={(e) => setCommuters(Math.max(10, Math.min(5000, Number(e.target.value) || 10)))}
              className="rw-tabular w-24 rounded-full border border-white/10 bg-[#111115] px-3 py-1.5 font-mono text-xs text-zinc-100 focus:border-emerald-400/50 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "Potential car trips avoided",
              node: <AnimatedNumber value={community.equivalentCarJourneys} decimals={1} />,
              sub: `at ${carOccupancy.toFixed(1)} avg. car occupancy`,
              color: "text-zinc-50",
            },
            {
              label: "Estimated CO₂e savings",
              node: <AnimatedNumber value={community.co2SavedKg} decimals={1} suffix=" kg" />,
              sub: `across ${community.busesNeeded} buses (${busPassengers} pax/bus)`,
              color: "text-emerald-300",
            },
            {
              label: "Est. fuel avoided",
              node: <AnimatedNumber value={community.fuelSavingsInr} prefix="₹" />,
              sub: `~${community.fuelLitresAvoided} L ${fuelType}`,
              color: "text-amber-200",
            },
            {
              label: "Avg. travel time tradeoff",
              node: `${extraTransitMin >= 0 ? "+" : ""}${extraTransitMin} min`,
              sub: (
                <input
                  type="range"
                  aria-label="Average time delta minutes"
                  min={-15}
                  max={30}
                  value={extraTransitMin}
                  onChange={(e) => setExtraTransitMin(Number(e.target.value))}
                  className="rw-slider rw-slider-cobalt mt-2 w-full"
                />
              ),
              color: "text-blue-300",
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rw-surface rounded-2xl p-5"
            >
              <p className="font-mono text-[10px] tracking-[0.07em] text-zinc-500 uppercase">
                {stat.label}
              </p>
              <p className={cn("rw-tabular mt-2 text-3xl font-medium tracking-tight", stat.color)}>
                {stat.node}
              </p>
              <div className="mt-2 text-xs text-zinc-500">{stat.sub}</div>
            </div>
          ))}
        </div>

        {/* Occupancy Sensitivity Chart */}
        <div className="rw-surface mt-6 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-medium text-zinc-100">
                CO₂e savings sensitivity by bus occupancy
              </h3>
              <p className="text-xs text-zinc-500">
                Shows why passenger load — not theoretical capacity — drives
                real transit efficiency.
              </p>
            </div>
            <span className="font-mono text-[10px] text-zinc-500 uppercase">
              {commuters} commuters · {tripDistanceKm} km
            </span>
          </div>

          <div className="mt-6 grid grid-cols-5 items-end gap-3 sm:gap-6">
            {community.sensitivity.map((bar) => (
              <div key={bar.occupancy} className="flex flex-col items-center">
                <span className="rw-tabular mb-2 font-mono text-[11px] text-emerald-300">
                  {bar.co2SavedKg.toFixed(0)} kg
                </span>
                <div className="flex h-36 w-full max-w-[84px] items-end rounded-xl bg-white/[0.03] p-1">
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{
                      height: `${Math.max(8, (bar.co2SavedKg / maxSensSaved) * 100)}%`,
                    }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    className={cn(
                      "w-full rounded-lg",
                      Math.abs(bar.occupancy - busPassengers) <= 5
                        ? "bg-emerald-400"
                        : "bg-emerald-500/40"
                    )}
                  />
                </div>
                <span className="rw-tabular mt-2.5 font-mono text-xs text-zinc-200">
                  {bar.occupancy} pax
                </span>
                <span className="font-mono text-[10px] text-zinc-500">
                  {bar.busesNeeded} bus{bar.busesNeeded > 1 ? "es" : ""}
                </span>
              </div>
            ))}
          </div>
        </div>
      </EditorialReveal>

      {/* EMISSIONS FACTORS REGISTRY */}
      <EditorialReveal className="border-t border-white/[0.08] pt-16">
        <h2 className="text-xl font-medium tracking-tight text-zinc-50">
          Emissions factor registry
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          Consistent <code className="font-mono text-xs text-zinc-300">WELL_TO_WHEEL</code>{" "}
          boundary across all modes. Illustrative ranges are explicitly marked.
        </p>

        <div className="mt-6 overflow-x-auto border-y border-white/[0.08]">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-white/[0.07] font-mono text-[10px] tracking-[0.08em] text-zinc-500 uppercase">
              <tr>
                <th className="py-3 pr-4">Mode</th>
                <th className="px-4 py-3">Vehicle &amp; energy</th>
                <th className="px-4 py-3">Assumed occ.</th>
                <th className="px-4 py-3">kg CO₂e / pkm</th>
                <th className="px-4 py-3">Boundary</th>
                <th className="py-3 pl-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-zinc-300">
              {factors.map((f) => (
                <tr key={f.id} className="transition hover:bg-white/[0.02]">
                  <td className="py-3 pr-4 font-mono text-[11px] font-medium text-zinc-100">
                    {f.mode}
                  </td>
                  <td className="px-4 py-3">
                    <span className="block text-zinc-200">{f.vehicleType}</span>
                    <span className="text-[11px] text-zinc-500">{f.fuelOrEnergy}</span>
                  </td>
                  <td className="rw-tabular px-4 py-3 font-mono">
                    {f.occupancyAssumed}
                  </td>
                  <td className="rw-tabular px-4 py-3 font-mono font-medium text-emerald-300">
                    {f.kgCo2ePerPassengerKm.toFixed(3)}
                  </td>
                  <td className="px-4 py-3 font-mono text-[10px] text-zinc-500">
                    {f.boundary}
                  </td>
                  <td className="py-3 pl-4 text-right">
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 font-mono text-[10px]",
                        f.isIllustrative
                          ? "border-amber-400/25 bg-amber-500/10 text-amber-200"
                          : "border-emerald-400/25 bg-emerald-500/10 text-emerald-300"
                      )}
                    >
                      {f.isIllustrative ? "Illustrative" : "Zero direct"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </EditorialReveal>
    </div>
  );
}
