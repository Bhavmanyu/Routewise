import { GoogleMapsShell } from "@/components/maps/google-maps-shell";
import { getGoogleRoutesStatus } from "@/lib/providers/google-routes";
import { buildCoverageRegistry } from "@/lib/providers/gtfs-catalog";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const registry = await buildCoverageRegistry();
  const google = getGoogleRoutesStatus();

  return (
    <GoogleMapsShell
      cities={registry.cities}
      googleConfigured={google.configured}
      initialMode="search"
    />
  );
}
