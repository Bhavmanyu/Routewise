import { LiveRadar } from "@/components/live/live-radar";
import { DEFAULT_CITY_SLUG } from "@/lib/config/cities";
import { buildCoverageRegistry } from "@/lib/providers/gtfs-catalog";

export const dynamic = "force-dynamic";

export default async function LivePage({
  searchParams,
}: {
  searchParams: Promise<{ city?: string }>;
}) {
  const sp = await searchParams;
  const registry = await buildCoverageRegistry();

  return (
    <LiveRadar
      cities={registry.cities}
      initialCitySlug={sp.city || DEFAULT_CITY_SLUG}
      otherLiveSystems={registry.otherLiveSystems}
    />
  );
}
