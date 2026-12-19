import { LandingExperience } from "@/components/landing/landing-experience";
import { buildCoverageRegistry } from "@/lib/providers/gtfs-catalog";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const registry = await buildCoverageRegistry();
  return (
    <LandingExperience
      cities={registry.cities}
      totalSystems={registry.totalSystemsDiscovered}
      totalLiveSystems={registry.totalLiveSystems}
      totalFeeds={registry.totalGtfsFeeds}
      catalogOk={!registry.systemsError && !registry.catalogError}
    />
  );
}
