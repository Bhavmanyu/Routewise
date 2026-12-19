import Link from "next/link";
import { AlertTriangle, ArrowUpRight, ExternalLink } from "lucide-react";
import { AppFooter } from "@/components/layout/app-footer";
import { DataStateBadge } from "@/components/ui/data-state-badge";
import { buildCoverageRegistry } from "@/lib/providers/gtfs-catalog";
import { formatCompactNumber, formatServiceWindow } from "@/lib/utils/format";

export const dynamic = "force-dynamic";

export default async function CitiesPage() {
  const registry = await buildCoverageRegistry();

  return (
    <div className="bg-[#09090B]">
      <div className="mx-auto max-w-[1440px] space-y-12 px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <header className="flex flex-col justify-between gap-6 border-b border-white/[0.08] pb-10 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] tracking-[0.14em] text-zinc-500 uppercase">
              Data Governance &amp; Registry
            </p>
            <h1 className="mt-3 text-4xl font-medium tracking-[-0.035em] text-zinc-50 sm:text-5xl">
              Coverage across{" "}
              <span className="font-[family-name:var(--font-serif)] italic text-zinc-300">
                India.
              </span>
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-zinc-400">
              Discovered live from Reclaim City&apos;s systems registry and GTFS
              feed catalogue. Every dataset&apos;s licence, realtime availability,
              and unofficial provenance is published plainly.
            </p>
          </div>
          <div className="font-mono text-xs text-zinc-500 lg:text-right">
            <p className="text-zinc-300">
              {registry.totalSystemsDiscovered} networks · {registry.totalLiveSystems} live ·{" "}
              {registry.totalGtfsFeeds} GTFS feeds
            </p>
            <p className="mt-1">
              Catalogue:{" "}
              {registry.catalogGeneratedAt
                ? new Date(registry.catalogGeneratedAt).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })
                : "Unavailable"}
            </p>
          </div>
        </header>

        <div className="divide-y divide-white/[0.08]">
          {registry.cities.map((city) => (
            <article key={city.slug} className="py-10 first:pt-2">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-2xl font-medium tracking-tight text-zinc-50">
                      {city.name}
                    </h2>
                    <span className="text-xs text-zinc-500">{city.state}</span>
                    <DataStateBadge
                      state={city.capabilities.liveBusPositions ? "LIVE" : "SCHEDULED"}
                      label={
                        city.capabilities.liveBusPositions ? "Live GPS" : "Schedule only"
                      }
                    />
                  </div>
                  <p className="mt-1.5 text-sm text-zinc-400">{city.tagline}</p>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href={`/live?city=${city.slug}`}
                    className="rounded-full border border-white/12 px-4 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.06]"
                  >
                    Radar
                  </Link>
                  <Link
                    href={`/plan?city=${city.slug}`}
                    className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-4 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-white"
                  >
                    Plan <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              {city.matchedFeeds.length > 0 && (
                <div className="mt-6 overflow-x-auto border-y border-white/[0.07]">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="border-b border-white/[0.06] font-mono text-[10px] tracking-[0.08em] text-zinc-500 uppercase">
                      <tr>
                        <th className="py-3 pr-4">Feed</th>
                        <th className="px-4 py-3">Modes</th>
                        <th className="px-4 py-3">Scale</th>
                        <th className="px-4 py-3">Service window</th>
                        <th className="px-4 py-3">Licence</th>
                        <th className="py-3 pl-4 text-right">Realtime</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.045] text-zinc-300">
                      {city.matchedFeeds.map((f) => (
                        <tr key={f.id}>
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-1.5 font-medium text-zinc-100">
                              {f.name}
                              {f.source?.url && (
                                <a
                                  href={f.source.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-zinc-500 hover:text-white"
                                  aria-label={`Source link for ${f.name}`}
                                >
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                            <span className="font-mono text-[10px] text-zinc-600">
                              {f.id}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] uppercase">
                            {f.modes.join(", ")}
                          </td>
                          <td className="rw-tabular px-4 py-3 font-mono text-[11px] text-zinc-400">
                            {formatCompactNumber(f.routes)}r ·{" "}
                            {formatCompactNumber(f.stops)}s ·{" "}
                            {formatCompactNumber(f.trips)}t
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-zinc-400">
                            {formatServiceWindow(f.service_start, f.service_end)}
                          </td>
                          <td className="px-4 py-3">
                            {f.source?.licence ? (
                              <span className="text-emerald-300">
                                {f.source.licence}
                              </span>
                            ) : (
                              <span className="text-amber-300">Unspecified</span>
                            )}
                          </td>
                          <td className="py-3 pl-4 text-right font-mono text-[10px] text-zinc-400">
                            {f.realtime?.vehicle_positions
                              ? "GPS + TripUpdates"
                              : f.realtime?.service_alerts
                              ? "Service Alerts"
                              : "None"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {city.licenceWarnings.length > 0 && (
                <div className="mt-4 space-y-2">
                  {city.licenceWarnings.map((warn) => (
                    <div
                      key={warn}
                      className="flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.05] px-3.5 py-2.5 text-xs text-amber-200/90"
                    >
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{warn}</span>
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>

        {registry.otherLiveSystems.length > 0 && (
          <section className="border-t border-white/[0.08] pt-10">
            <h2 className="text-lg font-medium text-zinc-100">
              Additional live networks discovered dynamically
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Automatically available via Reclaim City without code changes.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {registry.otherLiveSystems.map((s) => (
                <span
                  key={s.id}
                  className="rounded-full border border-white/[0.09] bg-white/[0.03] px-3.5 py-1.5 text-xs text-zinc-300"
                >
                  {s.name}{" "}
                  <span className="font-mono text-[10px] text-zinc-500">
                    ({s.id})
                  </span>
                </span>
              ))}
            </div>
          </section>
        )}
      </div>
      <AppFooter />
    </div>
  );
}
