import Link from "next/link";
import { RouteWiseMark } from "./app-header";

export function AppFooter() {
  return (
    <footer className="border-t border-white/[0.065] bg-[#09090B]">
      <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-end">
          <div className="max-w-lg">
            <div className="flex items-center gap-2.5">
              <RouteWiseMark className="h-5 w-5" />
              <span className="text-sm font-semibold tracking-tight text-zinc-100">
                RouteWise
              </span>
              <span className="text-xs text-zinc-600">·</span>
              <span className="font-[family-name:var(--font-serif)] text-sm italic text-zinc-400">
                Every journey has a better way.
              </span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-zinc-500">
              Transit discovery powered by{" "}
              <a
                href="https://api.reclaim.city/docs/"
                target="_blank"
                rel="noreferrer"
                className="text-zinc-400 underline decoration-white/15 underline-offset-2 hover:text-zinc-200"
              >
                Reclaim City
              </a>{" "}
              and{" "}
              <a
                href="https://maps.reclaim.city/gtfs/feeds.json"
                target="_blank"
                rel="noreferrer"
                className="text-zinc-400 underline decoration-white/15 underline-offset-2 hover:text-zinc-200"
              >
                India GTFS Catalog
              </a>
              . Basemaps by{" "}
              <a
                href="https://openfreemap.org/"
                target="_blank"
                rel="noreferrer"
                className="text-zinc-400 underline decoration-white/15 underline-offset-2 hover:text-zinc-200"
              >
                OpenFreeMap
              </a>{" "}
              / OpenStreetMap. All live, scheduled, estimated, user-input, and
              unavailable states are disclosed explicitly.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-zinc-500">
            <Link href="/plan" className="transition hover:text-zinc-100">
              Planner
            </Link>
            <Link href="/live" className="transition hover:text-zinc-100">
              Live Radar
            </Link>
            <Link href="/impact" className="transition hover:text-zinc-100">
              Impact
            </Link>
            <Link href="/cities" className="transition hover:text-zinc-100">
              Coverage
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
