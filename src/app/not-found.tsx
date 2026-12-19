import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#09090B] px-4 text-center text-zinc-100">
      <p className="font-mono text-xs tracking-[0.12em] text-zinc-500 uppercase">
        404
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        Page not found
      </h1>
      <p className="mt-2 text-sm text-zinc-400">
        Return to the live map to search places or plan a journey.
      </p>
      <Link
        href="/"
        className="mt-6 rounded-full bg-[#4285F4] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#1a73e8]"
      >
        Open RouteWise Map
      </Link>
    </div>
  );
}
