"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Compass, Leaf, Radar, Wallet } from "lucide-react";
import { SmartMap } from "@/components/map/smart-map";
import {
  AnimatedNumber,
  EditorialReveal,
  HeroEntrance,
} from "@/components/motion/primitives";
import { DataStateBadge } from "@/components/ui/data-state-badge";
import { AppFooter } from "@/components/layout/app-footer";
import type { CityCoverageRecord } from "@/lib/types/mobility";
import { formatCompactNumber } from "@/lib/utils/format";

export function LandingExperience({
  cities,
  totalSystems,
  totalLiveSystems,
  totalFeeds,
  catalogOk,
}: {
  cities: CityCoverageRecord[];
  totalSystems: number;
  totalLiveSystems: number;
  totalFeeds: number;
  catalogOk: boolean;
}) {
  const [heroCitySlug, setHeroCitySlug] = useState(cities[0]?.slug ?? "bengaluru");
  const heroCity = cities.find((c) => c.slug === heroCitySlug) ?? cities[0];

  return (
    <div className="bg-[#09090B]">
      {/* FULL-BLEED CINEMATIC MAP HERO */}
      <section className="relative min-h-[calc(100vh-4rem)] overflow-hidden border-b border-white/[0.06]">
        {/* Google Maps is the default hero provider, with the shared fallback. */}
        {heroCity && (
          <div className="absolute inset-0">
            <SmartMap
              center={heroCity.center}
              zoom={heroCity.defaultZoom}
              interactive={false}
              className="h-full w-full opacity-70"
            />
          </div>
        )}

        {/* Architectural vignette gradients keeping typography razor legible */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, #09090B 0%, rgba(9,9,11,0.92) 38%, rgba(9,9,11,0.42) 72%, rgba(9,9,11,0.68) 100%), linear-gradient(180deg, rgba(9,9,11,0.45) 0%, transparent 28%, rgba(9,9,11,0.95) 100%)",
          }}
        />

        <div className="relative z-10 mx-auto flex min-h-[calc(100vh-4rem)] max-w-[1440px] flex-col justify-between px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          {/* Top whisper line */}
          <HeroEntrance delay={0.05} className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex items-center gap-2.5 text-xs text-zinc-400">
              <DataStateBadge
                state={catalogOk ? "LIVE" : "UNAVAILABLE"}
                label={catalogOk ? "Open transit feeds active" : "Catalog unreachable"}
              />
              <span className="hidden font-mono text-[11px] text-zinc-500 sm:inline">
                {formatCompactNumber(totalSystems)} Indian networks ·{" "}
                {formatCompactNumber(totalFeeds)} GTFS feeds
              </span>
            </div>

            {/* Chic city camera switcher */}
            <div className="flex flex-wrap items-center gap-1 rounded-full border border-white/[0.08] bg-[#09090B]/70 p-1 backdrop-blur-xl">
              {cities.slice(0, 6).map((c) => {
                const active = c.slug === heroCitySlug;
                return (
                  <button
                    key={c.slug}
                    type="button"
                    onClick={() => setHeroCitySlug(c.slug)}
                    className={`relative rounded-full px-3 py-1 text-[11px] font-medium transition ${
                      active ? "text-zinc-950" : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="rw-hero-city-pill"
                        transition={{ type: "spring", stiffness: 400, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-zinc-100"
                      />
                    )}
                    <span className="relative z-10">{c.name}</span>
                  </button>
                );
              })}
            </div>
          </HeroEntrance>

          {/* Main editorial headline */}
          <div className="my-auto max-w-3xl py-16 lg:py-20">
            <HeroEntrance delay={0.12}>
              <h1 className="text-5xl font-medium tracking-[-0.04em] text-zinc-50 sm:text-6xl lg:text-[76px] lg:leading-[1.02]">
                Your city moves.
                <br />
                Make every journey{" "}
                <span className="font-[family-name:var(--font-serif)] font-normal italic text-emerald-300">
                  count.
                </span>
              </h1>
            </HeroEntrance>

            <HeroEntrance delay={0.22}>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-zinc-400 sm:text-lg">
                Compare city buses, metro, suburban rail, cycling, walking, and
                private vehicles side by side — with transparent costs,
                deterministic emissions, and honest data provenance.
              </p>
            </HeroEntrance>

            <HeroEntrance
              delay={0.32}
              className="mt-9 flex flex-wrap items-center gap-3.5"
            >
              <Link
                href={`/plan?city=${heroCitySlug}`}
                className="group inline-flex items-center gap-2 rounded-full bg-zinc-100 px-6 py-3.5 text-sm font-semibold text-zinc-950 transition hover:bg-white"
              >
                Plan a journey
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                href={`/live?city=${heroCitySlug}`}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#09090B]/60 px-6 py-3.5 text-sm font-medium text-zinc-200 backdrop-blur-md transition hover:border-white/30 hover:bg-white/[0.06]"
              >
                <Radar className="h-4 w-4 text-emerald-400" />
                Live bus radar
              </Link>
            </HeroEntrance>
          </div>

          {/* Bottom live telemetry bar */}
          <HeroEntrance
            delay={0.4}
            className="grid gap-6 border-t border-white/[0.09] pt-6 sm:grid-cols-4"
          >
            <div>
              <p className="font-mono text-[10px] tracking-[0.1em] text-zinc-500 uppercase">
                Transit Networks
              </p>
              <p className="rw-tabular mt-1 text-2xl font-medium tracking-tight text-zinc-50">
                <AnimatedNumber value={totalSystems} />
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] tracking-[0.1em] text-zinc-500 uppercase">
                Live GPS Feeds
              </p>
              <p className="rw-tabular mt-1 text-2xl font-medium tracking-tight text-emerald-300">
                <AnimatedNumber value={totalLiveSystems} />
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] tracking-[0.1em] text-zinc-500 uppercase">
                GTFS Datasets
              </p>
              <p className="rw-tabular mt-1 text-2xl font-medium tracking-tight text-zinc-50">
                <AnimatedNumber value={totalFeeds} />
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] tracking-[0.1em] text-zinc-500 uppercase">
                Active Focus
              </p>
              <p className="mt-1 flex items-center gap-2 text-lg font-medium text-zinc-100">
                <span>{heroCity?.name}</span>
                {heroCity && (
                  <DataStateBadge
                    state={heroCity.capabilities.liveBusPositions ? "LIVE" : "SCHEDULED"}
                    label={heroCity.capabilities.liveBusPositions ? "GPS" : "Timetable"}
                  />
                )}
              </p>
            </div>
          </HeroEntrance>
        </div>
      </section>

      {/* EDITORIAL PRINCIPLES — Open hairlines, zero card soup */}
      <section className="mx-auto max-w-[1440px] px-4 py-24 sm:px-6 lg:px-8">
        <EditorialReveal className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="font-mono text-[11px] tracking-[0.14em] text-zinc-500 uppercase">
              Philosophy
            </p>
            <h2 className="mt-3 text-3xl font-medium tracking-[-0.03em] text-zinc-50 sm:text-4xl">
              Conviction backed by{" "}
              <span className="font-[family-name:var(--font-serif)] italic text-zinc-300">
                arithmetic.
              </span>
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-zinc-400">
              People do not switch away from driving because of slogans. They
              switch when door-to-door time, real cost, and honest emissions
              sit clearly side by side.
            </p>
          </div>

          <div className="divide-y divide-white/[0.08] border-y border-white/[0.08] lg:col-span-7">
            {[
              {
                icon: Compass,
                title: "Multimodal by default",
                body: "Walk, bus, metro, rail, two-wheeler, car, and optional auto-rickshaw options ranked on one normalized ledger — leg by leg, transfer by transfer.",
              },
              {
                icon: Wallet,
                title: "Zero fabricated fares",
                body: "Official operator fares and user-entered fuel formulas are strictly separated. When a complete itinerary fare cannot be verified, RouteWise shows Fare unavailable — never ₹0.",
              },
              {
                icon: Leaf,
                title: "Consistent carbon accounting",
                body: "Every vehicle runs under one well-to-wheel passenger-km boundary. Electric buses and metro rail carry grid-adjusted emissions rather than claiming zero.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex gap-5 py-7">
                  <Icon className="mt-1 h-5 w-5 shrink-0 text-emerald-400" />
                  <div>
                    <h3 className="text-base font-medium text-zinc-100">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
                      {item.body}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </EditorialReveal>
      </section>

      {/* CITY INDEX — Swiss editorial grid */}
      <section className="border-t border-white/[0.065] bg-[#0B0B0F]">
        <div className="mx-auto max-w-[1440px] px-4 py-24 sm:px-6 lg:px-8">
          <EditorialReveal className="mb-12 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] tracking-[0.14em] text-zinc-500 uppercase">
                Live Coverage Registry
              </p>
              <h2 className="mt-2 text-3xl font-medium tracking-[-0.03em] text-zinc-50 sm:text-4xl">
                Six launch cities, live verified.
              </h2>
            </div>
            <Link
              href="/cities"
              className="group inline-flex items-center gap-1.5 text-sm text-zinc-300 transition hover:text-white"
            >
              Inspect datasets &amp; licences
              <ArrowUpRight className="h-4 w-4 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white" />
            </Link>
          </EditorialReveal>

          <div className="grid border-t border-l border-white/[0.07] sm:grid-cols-2 lg:grid-cols-3">
            {cities.map((city, i) => (
              <EditorialReveal key={city.slug} delay={i * 0.04}>
                <Link
                  href={`/plan?city=${city.slug}`}
                  className="group flex h-full flex-col justify-between border-r border-b border-white/[0.07] p-7 transition hover:bg-white/[0.025]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-xl font-medium tracking-tight text-zinc-100 transition group-hover:text-white">
                          {city.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-zinc-500">
                          {city.state}
                        </p>
                      </div>
                      <DataStateBadge
                        state={city.capabilities.liveBusPositions ? "LIVE" : "SCHEDULED"}
                        label={city.capabilities.liveBusPositions ? "Live GPS" : "Schedule"}
                      />
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-zinc-400">
                      {city.tagline}
                    </p>
                  </div>

                  <div className="mt-8 flex items-center justify-between pt-4 font-mono text-[11px] text-zinc-400">
                    <span className="rw-tabular">
                      {formatCompactNumber(city.totalRoutes)} routes ·{" "}
                      {formatCompactNumber(city.totalStops)} stops
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-zinc-600 transition group-hover:translate-x-1 group-hover:text-emerald-400" />
                  </div>
                </Link>
              </EditorialReveal>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="mx-auto max-w-[1440px] px-4 py-24 sm:px-6 lg:px-8">
        <EditorialReveal className="flex flex-col items-start justify-between gap-8 border-t border-white/[0.08] pt-16 lg:flex-row lg:items-end">
          <div>
            <p className="font-[family-name:var(--font-serif)] text-4xl italic text-zinc-200 sm:text-5xl">
              Every journey has a better way.
            </p>
            <p className="mt-3 max-w-lg text-sm text-zinc-400">
              Test the counterfactual Bus vs. Cars simulator or plan a real
              transit route across India in guest mode.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/impact"
              className="rounded-full border border-white/15 px-6 py-3 text-sm font-medium text-zinc-200 transition hover:border-white/30 hover:bg-white/[0.04]"
            >
              Simulate community impact
            </Link>
            <Link
              href="/plan"
              className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-6 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
            >
              Start planning
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </EditorialReveal>
      </section>

      <AppFooter />
    </div>
  );
}
