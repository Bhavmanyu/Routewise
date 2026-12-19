import { NextResponse } from "next/server";
import { buildCoverageRegistry } from "@/lib/providers/gtfs-catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  const registry = await buildCoverageRegistry();
  return NextResponse.json(registry, {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
