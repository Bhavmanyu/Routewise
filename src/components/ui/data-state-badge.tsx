import { cn } from "@/lib/utils/cn";
import type { DataFreshnessState } from "@/lib/types/mobility";

const CONFIG: Record<
  DataFreshnessState | "STALE",
  { wrap: string; dot: string; label: string; ping?: boolean }
> = {
  LIVE: {
    wrap: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
    label: "Live",
    ping: true,
  },
  SCHEDULED: {
    wrap: "border-blue-400/25 bg-blue-500/10 text-blue-300",
    dot: "bg-blue-400",
    label: "Scheduled",
  },
  ESTIMATED: {
    wrap: "border-amber-400/25 bg-amber-500/10 text-amber-200",
    dot: "bg-amber-400",
    label: "Estimated",
  },
  "USER-INPUT": {
    wrap: "border-zinc-500/30 bg-zinc-500/12 text-zinc-200",
    dot: "bg-zinc-300",
    label: "User input",
  },
  STALE: {
    wrap: "border-amber-500/30 bg-amber-500/12 text-amber-300",
    dot: "bg-amber-400",
    label: "Stale feed",
  },
  UNAVAILABLE: {
    wrap: "border-zinc-700/70 bg-zinc-800/50 text-zinc-400",
    dot: "bg-zinc-500",
    label: "Unavailable",
  },
};

export function DataStateBadge({
  state,
  label,
  className,
}: {
  state: DataFreshnessState | "STALE";
  label?: string;
  className?: string;
}) {
  const s = CONFIG[state];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium tracking-[0.04em] uppercase",
        s.wrap,
        className
      )}
    >
      <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
        {s.ping && (
          <span
            className={cn(
              "rw-live-ring absolute inline-flex h-full w-full rounded-full opacity-70",
              s.dot
            )}
          />
        )}
        <span className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", s.dot)} />
      </span>
      {label ?? s.label}
    </span>
  );
}
