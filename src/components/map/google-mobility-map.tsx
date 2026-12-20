"use client";

import { useEffect, useRef, useState } from "react";
import { MobilityMap, type MobilityMapProps } from "@/components/map/mobility-map";
import type { GeoPoint, TransportMode } from "@/lib/types/mobility";
import { formatAgeSeconds } from "@/lib/utils/format";

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    google?: any;
    gm_authFailure?: () => void;
    __rwGoogleLoader?: Promise<boolean>;
  }
}

/**
 * Authentic, ultra-calm Google Maps Night palette.
 * Business POI clutter is turned off so roads, transit, and routes breathe cleanly.
 */
const GOOGLE_DARK_STYLES = [
  { elementType: "geometry", stylers: [{ color: "#1d2229" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#181c22" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#8c96a4" }] },
  { featureType: "administrative.locality", elementType: "labels.text.fill", stylers: [{ color: "#cfd6df" }] },
  { featureType: "administrative.neighborhood", elementType: "labels.text.fill", stylers: [{ color: "#8b95a3" }] },
  { featureType: "poi.business", stylers: [{ visibility: "off" }] },
  { featureType: "poi.attraction", stylers: [{ visibility: "off" }] },
  { featureType: "poi.government", stylers: [{ visibility: "off" }] },
  { featureType: "poi.place_of_worship", stylers: [{ visibility: "off" }] },
  { featureType: "poi.school", stylers: [{ visibility: "off" }] },
  { featureType: "poi.sports_complex", stylers: [{ visibility: "off" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#1d2b25" }] },
  { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#5d7d6e" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#2a3039" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#1d2229" }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#7f8997" }] },
  { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#323a45" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#3c4654" }] },
  { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#262d36" }] },
  { featureType: "road.highway", elementType: "labels.text.fill", stylers: [{ color: "#b1bac7" }] },
  { featureType: "transit", elementType: "geometry", stylers: [{ color: "#26303d" }] },
  { featureType: "transit.station", elementType: "labels.text.fill", stylers: [{ color: "#8ab4f8" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#131b26" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#536982" }] },
];

/**
 * Clean daytime Google Maps palette with muted business POI noise.
 */
const GOOGLE_LIGHT_STYLES = [
  { featureType: "poi.business", stylers: [{ visibility: "off" }] },
  { featureType: "poi.attraction", stylers: [{ visibility: "off" }] },
  { featureType: "poi.government", stylers: [{ visibility: "off" }] },
  { featureType: "poi.place_of_worship", stylers: [{ visibility: "off" }] },
  { featureType: "poi.sports_complex", stylers: [{ visibility: "off" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#dadce0" }] },
  { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#bdc1c6" }] },
  { featureType: "transit.station", elementType: "labels.text.fill", stylers: [{ color: "#1a73e8" }] },
];

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Signature Google Maps route colors — unmistakable cobalt blue that NEVER
 * collides with Traffic Layer green/orange/red.
 */
function routeColors(mode: TransportMode, mapTheme: "dark" | "light"): { stroke: string; casing: string } {
  switch (mode) {
    case "METRO":
    case "SUBURBAN_RAIL":
    case "TRAIN":
    case "MONORAIL":
      return mapTheme === "dark"
        ? { stroke: "#8AB4F8", casing: "#174EA6" }
        : { stroke: "#1A73E8", casing: "#0D47A1" };
    case "BIKE":
      return mapTheme === "dark"
        ? { stroke: "#81C995", casing: "#137333" }
        : { stroke: "#188038", casing: "#0D652D" };
    case "WALK":
      return mapTheme === "dark"
        ? { stroke: "#9AA0A6", casing: "#1D2229" }
        : { stroke: "#5F6368", casing: "#FFFFFF" };
    default:
      // CAR, TWO_WHEELER, AUTO_RICKSHAW, BUS, BRT — pure Google Maps blue
      return mapTheme === "dark"
        ? { stroke: "#4285F4", casing: "#174EA6" }
        : { stroke: "#1A73E8", casing: "#1557B0" };
  }
}

function loadGoogleMapsScript(apiKey: string): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.google?.maps?.Map) return Promise.resolve(true);
  if (window.__rwGoogleLoader) return window.__rwGoogleLoader;

  window.__rwGoogleLoader = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&loading=async`;
    script.async = true;
    script.defer = true;
    const timeout = setTimeout(() => resolve(false), 9000);
    script.onload = () => {
      let tries = 0;
      const check = () => {
        if (window.google?.maps?.Map) {
          clearTimeout(timeout);
          resolve(true);
        } else if (++tries > 40) {
          clearTimeout(timeout);
          resolve(false);
        } else {
          setTimeout(check, 75);
        }
      };
      check();
    };
    script.onerror = () => {
      clearTimeout(timeout);
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return window.__rwGoogleLoader;
}

export interface SmartMapProps extends MobilityMapProps {
  showTraffic?: boolean;
  mapTheme?: "dark" | "light";
  userLocation?: (GeoPoint & { accuracyM?: number }) | null;
  preferGoogle?: boolean;
  onGoogleFallback?: (reason: string) => void;
  showNativeZoom?: boolean;
  recenterNonce?: number;
}

export function GoogleMobilityMap({
  center,
  zoom = 13,
  journeys = [],
  selectedJourneyId = null,
  origin = null,
  destination = null,
  liveVehicles = [],
  interactive = true,
  pickMode = null,
  onMapClick,
  paddingLeft = 0,
  showTraffic = false,
  mapTheme = "dark",
  userLocation = null,
  onGoogleFallback,
  showNativeZoom = true,
  recenterNonce = 0,
  className = "h-full w-full",
}: SmartMapProps) {
  const jsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY || "";
  const containerRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const trafficRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const overlaysRef = useRef<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const infoWindowRef = useRef<any>(null);
  const pickModeRef = useRef(pickMode);
  const onMapClickRef = useRef(onMapClick);

  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(!jsKey);

  useEffect(() => {
    pickModeRef.current = pickMode;
    onMapClickRef.current = onMapClick;
    if (mapRef.current) {
      mapRef.current.setOptions({
        draggableCursor: pickMode ? "crosshair" : null,
      });
    }
  }, [pickMode, onMapClick]);

  // Initialize Google Map ONCE (1 map load per visit — protects billing!)
  useEffect(() => {
    if (!jsKey || !containerRef.current || mapRef.current) return;
    let cancelled = false;

    const prevAuthFail = window.gm_authFailure;
    window.gm_authFailure = () => {
      if (!cancelled) {
        setFailed(true);
        onGoogleFallback?.("Switched to OpenFreeMap.");
      }
      prevAuthFail?.();
    };

    loadGoogleMapsScript(jsKey).then((ok) => {
      if (cancelled) return;
      if (!ok || !window.google?.maps?.Map || !containerRef.current) {
        setFailed(true);
        onGoogleFallback?.("Switched to OpenFreeMap.");
        return;
      }

      const gmaps = window.google.maps;
      const map = new gmaps.Map(containerRef.current, {
        center: { lat: center.lat, lng: center.lon },
        zoom,
        styles: mapTheme === "dark" ? GOOGLE_DARK_STYLES : GOOGLE_LIGHT_STYLES,
        disableDefaultUI: true,
        zoomControl: showNativeZoom && interactive,
        zoomControlOptions: { position: gmaps.ControlPosition.RIGHT_BOTTOM },
        gestureHandling: interactive ? "greedy" : "none",
        keyboardShortcuts: interactive,
        clickableIcons: false,
        backgroundColor: mapTheme === "dark" ? "#1d2229" : "#e8eaed",
      });

      const traffic = new gmaps.TrafficLayer();
      if (showTraffic) traffic.setMap(map);

      const infoWindow = new gmaps.InfoWindow();

      map.addListener("click", (e: { latLng?: { lat: () => number; lng: () => number } }) => {
        if (pickModeRef.current && onMapClickRef.current && e.latLng) {
          onMapClickRef.current({ lat: e.latLng.lat(), lon: e.latLng.lng() });
        }
      });

      mapRef.current = map;
      trafficRef.current = traffic;
      infoWindowRef.current = infoWindow;
      setReady(true);
    });

    return () => {
      cancelled = true;
      window.gm_authFailure = prevAuthFail;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jsKey]);

  // Switch light / dark style instantaneously (zero extra billing!)
  useEffect(() => {
    if (!mapRef.current || !ready) return;
    mapRef.current.setOptions({
      styles: mapTheme === "dark" ? GOOGLE_DARK_STYLES : GOOGLE_LIGHT_STYLES,
      backgroundColor: mapTheme === "dark" ? "#1d2229" : "#e8eaed",
    });
  }, [mapTheme, ready]);

  // Toggle live traffic layer (OFF by default — zero extra billing!)
  useEffect(() => {
    if (!trafficRef.current || !mapRef.current) return;
    trafficRef.current.setMap(showTraffic ? mapRef.current : null);
  }, [showTraffic, ready]);

  // Smooth pan when city / user GPS location updates (when no route bounds override)
  useEffect(() => {
    if (!mapRef.current || !ready || journeys.length > 0) return;
    mapRef.current.panTo({ lat: center.lat, lng: center.lon });
    mapRef.current.setZoom(zoom);
  }, [center.lat, center.lon, zoom, ready, journeys.length, recenterNonce]);

  // Render crisp Google-Maps-authentic polylines, markers, GPS dot & live buses
  useEffect(() => {
    if (!mapRef.current || !ready || !window.google?.maps) return;
    const gmaps = window.google.maps;
    const map = mapRef.current;

    for (const ov of overlaysRef.current) {
      ov.setMap(null);
    }
    overlaysRef.current = [];

    const activeId = selectedJourneyId ?? journeys[0]?.id ?? null;
    const bounds = new gmaps.LatLngBounds();
    let hasBounds = false;

    // Quiet grey alternate routes (never shout against selected route or traffic!)
    for (const j of journeys) {
      if (j.id === activeId) continue;
      for (const leg of j.legs) {
        if (!leg.geometry || leg.geometry.length < 2) continue;
        const path = leg.geometry.map(([lon, lat]) => ({ lat, lng: lon }));
        overlaysRef.current.push(
          new gmaps.Polyline({
            path,
            strokeColor: mapTheme === "dark" ? "#5F6368" : "#9AA0A6",
            strokeOpacity: 0.55,
            strokeWeight: 4,
            zIndex: 1,
            map,
          })
        );
      }
    }

    // Selected route — pure Google Maps signature blue with crisp casing border
    const activeJourney = journeys.find((j) => j.id === activeId);
    if (activeJourney) {
      for (const leg of activeJourney.legs) {
        if (!leg.geometry || leg.geometry.length < 2) continue;
        const path = leg.geometry.map(([lon, lat]) => ({ lat, lng: lon }));
        for (const p of path) {
          bounds.extend(p);
          hasBounds = true;
        }
        const { stroke, casing } = routeColors(leg.mode, mapTheme);

        if (leg.mode === "WALK") {
          overlaysRef.current.push(
            new gmaps.Polyline({
              path,
              strokeOpacity: 0,
              icons: [
                {
                  icon: {
                    path: gmaps.SymbolPath.CIRCLE,
                    fillColor: stroke,
                    fillOpacity: 1,
                    strokeColor: casing,
                    strokeWeight: 1,
                    scale: 2.8,
                  },
                  offset: "0",
                  repeat: "12px",
                },
              ],
              zIndex: 5,
              map,
            })
          );
        } else {
          // Outer dark casing (separates route cleanly even when Traffic Layer is ON!)
          overlaysRef.current.push(
            new gmaps.Polyline({
              path,
              strokeColor: mapTheme === "dark" ? "#0B192C" : "#FFFFFF",
              strokeOpacity: 0.9,
              strokeWeight: 10,
              zIndex: 3,
              map,
            }),
            new gmaps.Polyline({
              path,
              strokeColor: casing,
              strokeOpacity: 1,
              strokeWeight: 7,
              zIndex: 4,
              map,
            }),
            new gmaps.Polyline({
              path,
              strokeColor: stroke,
              strokeOpacity: 1,
              strokeWeight: 4.8,
              zIndex: 5,
              map,
            })
          );
        }

        // Crisp white-filled transfer stop dot
        if (leg.role === "ride" && leg.fromCoord) {
          overlaysRef.current.push(
            new gmaps.Marker({
              position: { lat: leg.fromCoord.lat, lng: leg.fromCoord.lon },
              map,
              title: leg.fromName,
              icon: {
                path: gmaps.SymbolPath.CIRCLE,
                scale: 4.8,
                fillColor: "#FFFFFF",
                fillOpacity: 1,
                strokeColor: casing,
                strokeWeight: 2,
              },
              zIndex: 7,
            })
          );
        }
      }
    }

    // Origin circle & classic red/blue destination pin
    if (origin) {
      bounds.extend({ lat: origin.lat, lng: origin.lon });
      hasBounds = true;
      overlaysRef.current.push(
        new gmaps.Marker({
          position: { lat: origin.lat, lng: origin.lon },
          map,
          title: origin.name ?? "Origin",
          icon: {
            path: gmaps.SymbolPath.CIRCLE,
            scale: 7,
            fillColor: "#FFFFFF",
            fillOpacity: 1,
            strokeColor: "#1A73E8",
            strokeWeight: 3,
          },
          zIndex: 10,
        })
      );
    }

    if (destination) {
      bounds.extend({ lat: destination.lat, lng: destination.lon });
      hasBounds = true;
      overlaysRef.current.push(
        new gmaps.Marker({
          position: { lat: destination.lat, lng: destination.lon },
          map,
          title: destination.name ?? "Destination",
          icon: {
            path: "M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5S10.62 6.5 12 6.5s2.5 1.12 2.5 2.5S13.38 11.5 12 11.5z",
            fillColor: "#EA4335",
            fillOpacity: 1,
            strokeColor: "#FFFFFF",
            strokeWeight: 1.4,
            scale: 1.65,
            anchor: new gmaps.Point(12, 22),
          },
          zIndex: 11,
        })
      );
    }

    // Live device GPS blue dot + translucent accuracy ring (exact Google Maps style!)
    if (userLocation) {
      overlaysRef.current.push(
        new gmaps.Circle({
          center: { lat: userLocation.lat, lng: userLocation.lon },
          radius: Math.min(220, Math.max(20, userLocation.accuracyM ?? 45)),
          fillColor: "#4285F4",
          fillOpacity: 0.16,
          strokeColor: "#4285F4",
          strokeOpacity: 0.45,
          strokeWeight: 1,
          map,
          zIndex: 8,
        }),
        new gmaps.Marker({
          position: { lat: userLocation.lat, lng: userLocation.lon },
          map,
          title: "Your location",
          icon: {
            path: gmaps.SymbolPath.CIRCLE,
            scale: 7,
            fillColor: "#4285F4",
            fillOpacity: 1,
            strokeColor: "#FFFFFF",
            strokeWeight: 2.6,
          },
          zIndex: 12,
        })
      );
    }

    // Live Reclaim City bus GPS markers (clean crisp blue/white pins, amber if stale!)
    for (const v of liveVehicles) {
      const marker = new gmaps.Marker({
        position: { lat: v.lat, lng: v.lon },
        map,
        title: `Bus ${v.route ?? v.busId}`,
        icon: {
          path: gmaps.SymbolPath.CIRCLE,
          scale: v.isStale ? 4.8 : 5.6,
          fillColor: v.isStale ? "#F29900" : "#1A73E8",
          fillOpacity: 1,
          strokeColor: "#FFFFFF",
          strokeWeight: 1.8,
        },
        zIndex: v.isStale ? 6 : 9,
      });
      marker.addListener("click", () => {
        const ageLabel = formatAgeSeconds(v.fixAgeSeconds);
        infoWindowRef.current?.setContent(`
          <div style="font-family:var(--font-sans);background:${mapTheme === "dark" ? "#1e232a" : "#ffffff"};color:${mapTheme === "dark" ? "#f1f3f4" : "#202124"};min-width:185px;font-size:12px;padding:2px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:3px;">
              <strong style="font-size:13px;">Route ${escapeHtml(v.route || "—")}</strong>
              <span style="font-family:var(--font-mono);font-size:9px;padding:1px 6px;border-radius:999px;background:${v.isStale ? "rgba(242,153,0,0.2)" : "rgba(26,115,232,0.18)"};color:${v.isStale ? "#fbbc04" : "#8ab4f8"};text-transform:uppercase;">
                ${v.isStale ? "STALE" : "LIVE"}
              </span>
            </div>
            <div style="opacity:0.75;font-family:var(--font-mono);font-size:11px;">Bus ${escapeHtml(v.busId)}</div>
            <div style="opacity:0.65;font-size:11px;margin-top:3px;">Fix: ${escapeHtml(ageLabel)}${v.serviceClass ? ` · ${escapeHtml(v.serviceClass)}` : ""}</div>
          </div>
        `);
        infoWindowRef.current?.open({ map, anchor: marker });
      });
      overlaysRef.current.push(marker);
    }

    if (hasBounds && activeJourney) {
      map.fitBounds(bounds, {
        top: 84,
        bottom: 84,
        left: Math.max(48, paddingLeft + 40),
        right: 68,
      });
    }
  }, [ready, journeys, selectedJourneyId, origin, destination, liveVehicles, userLocation, paddingLeft, mapTheme]);

  if (failed) {
    return (
      <MobilityMap
        center={center}
        zoom={zoom}
        journeys={journeys}
        selectedJourneyId={selectedIdFallback(selectedJourneyId)}
        origin={origin}
        destination={destination}
        liveVehicles={liveVehicles}
        interactive={interactive}
        pickMode={pickMode}
        onMapClick={onMapClick}
        paddingLeft={paddingLeft}
        className={className}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className={className}
      aria-label="Google Maps interactive canvas"
    />
  );
}

function selectedIdFallback(id: string | null) {
  return id;
}
