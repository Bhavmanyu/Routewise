"use client";

import { GoogleMobilityMap, type SmartMapProps } from "@/components/map/google-mobility-map";
import { MobilityMap } from "@/components/map/mobility-map";

/**
 * Unified map renderer:
 * - Uses official Google Maps JS Dark + Live Traffic Layer on interactive pages
 *   when NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY is set and preferred.
 * - Falls back automatically to free OpenFreeMap (MapLibre) with zero breakage.
 */
export function SmartMap({ preferGoogle = true, ...props }: SmartMapProps) {
  const hasGoogleJs = Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY);
  if (preferGoogle && hasGoogleJs) {
    return <GoogleMobilityMap {...props} />;
  }
  return <MobilityMap {...props} />;
}
