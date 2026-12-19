export function formatCompactNumber(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: value >= 1000 ? 0 : 1,
  }).format(value);
}

export function formatCurrencyInr(amount: number | null, currency = "INR"): string {
  if (amount === null || Number.isNaN(amount)) return "Fare unavailable";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: amount % 1 === 0 ? 0 : 1,
  }).format(amount);
}

export function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 0) return "—";
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded} min`;
  const hrs = Math.floor(rounded / 60);
  const rem = rounded % 60;
  return rem === 0 ? `${hrs} hr` : `${hrs} hr ${rem} min`;
}

export function formatAgeSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "unknown";
  if (seconds < 60) return `${Math.round(seconds)}s ago`;
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

export function formatServiceWindow(start: string, end: string): string {
  const fmt = (yyyymmdd: string) => {
    if (!/^\d{8}$/.test(yyyymmdd)) return yyyymmdd;
    const y = yyyymmdd.slice(0, 4);
    const m = Number(yyyymmdd.slice(4, 6)) - 1;
    const d = Number(yyyymmdd.slice(6, 8));
    const date = new Date(Date.UTC(Number(y), m, d));
    return date.toLocaleDateString("en-IN", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  };
  return `${fmt(start)} – ${fmt(end)}`;
}
