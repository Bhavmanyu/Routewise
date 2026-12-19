"use client";

import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MapLibreMap, GeoJSONSource, MapLayerMouseEvent, MapMouseEvent } from "maplibre-gl";
import type { Feature, FeatureCollection, LineString, Point } from "geojson";
import type {
  GeoPoint,
  LiveBusVehicle,
  NormalizedJourney,
  TransportMode,
} from "@/lib/types/mobility";
import { formatAgeSeconds } from "@/lib/utils/format";

const DEFAULT_STYLE =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL &&
  process.env.NEXT_PUBLIC_MAP_STYLE_URL.includes("dark")
    ? process.env.NEXT_PUBLIC_MAP_STYLE_URL
    : "https://tiles.openfreemap.org/styles/dark";

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function modeColor(mode: TransportMode): string {
  switch (mode) {
    case "WALK":
      return "#9AA0A6";
    case "BIKE":
      return "#81C995";
    case "METRO":
    case "SUBURBAN_RAIL":
    case "TRAIN":
    case "MONORAIL":
      return "#8AB4F8";
    default:
      return "#4285F4";
  }
}

export interface MobilityMapProps {
  center: GeoPoint;
  zoom?: number;
  journeys?: NormalizedJourney[];
  selectedJourneyId?: string | null;
  origin?: GeoPoint | null;
  destination?: GeoPoint | null;
  liveVehicles?: LiveBusVehicle[];
  stops?: Array<{ name: string; lat: number; lon: number; stop_ids?: string[] }>;
  interactive?: boolean;
  pickMode?: "origin" | "destination" | null;
  onMapClick?: (point: GeoPoint) => void;
  paddingLeft?: number;
  className?: string;
}

export function MobilityMap({
  center,
  zoom = 12,
  journeys = [],
  selectedJourneyId = null,
  origin = null,
  destination = null,
  liveVehicles = [],
  stops = [],
  interactive = true,
  pickMode = null,
  onMapClick,
  paddingLeft = 0,
  className = "h-full w-full",
}: MobilityMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const readyRef = useRef(false);
  const pendingApplyRef = useRef<(() => void) | null>(null);
  const onMapClickRef = useRef(onMapClick);
  const pickModeRef = useRef(pickMode);
  const popupRef = useRef<maplibregl.Popup | null>(null);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
    pickModeRef.current = pickMode;
    if (mapRef.current) {
      mapRef.current.getCanvas().style.cursor = pickMode ? "crosshair" : "";
    }
  }, [onMapClick, pickMode]);

  // Initialize MapLibre once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    // Serve self-contained MapLibre v6 module worker cleanly from /public
    maplibregl.setWorkerUrl("/maplibre-gl-worker.js");

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: DEFAULT_STYLE,
      center: [center.lon, center.lat],
      zoom,
      interactive,
      attributionControl: { compact: true },
      pitchWithRotate: false,
    });

    if (interactive) {
      map.addControl(
        new maplibregl.NavigationControl({ showCompass: false }),
        "bottom-right"
      );
    }

    map.on("load", () => {
      readyRef.current = true;

      // Empty GeoJSON sources
      const emptyFc: FeatureCollection = { type: "FeatureCollection", features: [] };

      map.addSource("rw-routes", { type: "geojson", data: emptyFc });
      map.addSource("rw-points", { type: "geojson", data: emptyFc });
      map.addSource("rw-stops", { type: "geojson", data: emptyFc });
      map.addSource("rw-vehicles", { type: "geojson", data: emptyFc });

      // Inactive routes (subtle background lines)
      map.addLayer({
        id: "rw-routes-inactive",
        type: "line",
        source: "rw-routes",
        filter: ["==", ["get", "active"], false],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#71717A",
          "line-width": 2.5,
          "line-opacity": 0.28,
        },
      });

      // Active route soft ambient casing
      map.addLayer({
        id: "rw-routes-active-glow",
        type: "line",
        source: "rw-routes",
        filter: ["all", ["==", ["get", "active"], true], ["!=", ["get", "isWalk"], true]],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": 10,
          "line-blur": 8,
          "line-opacity": 0.35,
        },
      });

      // Active solid route stroke (non-walk)
      map.addLayer({
        id: "rw-routes-active-solid",
        type: "line",
        source: "rw-routes",
        filter: ["all", ["==", ["get", "active"], true], ["!=", ["get", "isWalk"], true]],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": 4,
          "line-opacity": 0.96,
        },
      });

      // Active dashed walk leg
      map.addLayer({
        id: "rw-routes-active-walk",
        type: "line",
        source: "rw-routes",
        filter: ["all", ["==", ["get", "active"], true], ["==", ["get", "isWalk"], true]],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#E4E4E7",
          "line-width": 3,
          "line-dasharray": [1.5, 2.2],
          "line-opacity": 0.88,
        },
      });

      // Transit stops
      map.addLayer({
        id: "rw-stops-layer",
        type: "circle",
        source: "rw-stops",
        paint: {
          "circle-radius": 4,
          "circle-color": "#09090B",
          "circle-stroke-width": 1.6,
          "circle-stroke-color": "#60A5FA",
        },
      });

      // Live / stale bus vehicles
      map.addLayer({
        id: "rw-vehicles-halo",
        type: "circle",
        source: "rw-vehicles",
        filter: ["==", ["get", "isStale"], false],
        paint: {
          "circle-radius": 11,
          "circle-color": "#10B981",
          "circle-opacity": 0.22,
        },
      });

      map.addLayer({
        id: "rw-vehicles-dot",
        type: "circle",
        source: "rw-vehicles",
        paint: {
          "circle-radius": 5.5,
          "circle-color": [
            "case",
            ["==", ["get", "isStale"], true],
            "#E5A93C",
            "#34D399",
          ],
          "circle-stroke-width": 1.8,
          "circle-stroke-color": "#09090B",
        },
      });

      // Origin / destination / transfer nodes
      map.addLayer({
        id: "rw-points-halo",
        type: "circle",
        source: "rw-points",
        filter: ["!=", ["get", "kind"], "transfer"],
        paint: {
          "circle-radius": 14,
          "circle-color": [
            "case",
            ["==", ["get", "kind"], "destination"],
            "#10B981",
            "#F5F5F4",
          ],
          "circle-opacity": 0.16,
        },
      });

      map.addLayer({
        id: "rw-points-core",
        type: "circle",
        source: "rw-points",
        paint: {
          "circle-radius": [
            "case",
            ["==", ["get", "kind"], "transfer"],
            4.5,
            6.5,
          ],
          "circle-color": [
            "case",
            ["==", ["get", "kind"], "origin"],
            "#FAFAFA",
            ["==", ["get", "kind"], "destination"],
            "#34D399",
            "#09090B",
          ],
          "circle-stroke-width": 2.2,
          "circle-stroke-color": [
            "case",
            ["==", ["get", "kind"], "transfer"],
            "#60A5FA",
            "#09090B",
          ],
        },
      });

      // Interactive vehicle popups
      map.on("click", "rw-vehicles-dot", (e: MapLayerMouseEvent) => {
        const feat = e.features?.[0];
        if (!feat || feat.geometry.type !== "Point") return;
        const props = feat.properties ?? {};
        const coords = feat.geometry.coordinates as [number, number];
        const stale = props.isStale === true || props.isStale === "true";
        const ageLabel = formatAgeSeconds(Number(props.fixAgeSeconds ?? 0));
        const html = `
          <div style="font-family:var(--font-sans);min-width:190px;font-size:12px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
              <strong style="font-size:13px;color:#fafafa;">Route ${escapeHtml(props.route || "—")}</strong>
              <span style="font-family:var(--font-mono);font-size:9px;padding:2px 6px;border-radius:999px;border:1px solid ${stale ? "rgba(229,169,60,0.4)" : "rgba(52,211,153,0.4)"};color:${stale ? "#fcd34d" : "#6ee7b7"};text-transform:uppercase;">
                ${stale ? "STALE" : "LIVE GPS"}
              </span>
            </div>
            <div style="color:#a1a1aa;font-family:var(--font-mono);font-size:11px;">Bus ${escapeHtml(props.busId || "—")}</div>
            <div style="color:#71717a;font-size:11px;margin-top:4px;">GPS fix: ${escapeHtml(ageLabel)}${props.serviceClass ? ` · ${escapeHtml(props.serviceClass)}` : ""}${props.electricVerified === true ? " · Verified EV" : ""}</div>
            ${stale ? `<div style="color:#fbbf24;font-size:10px;margin-top:6px;">Position is outdated — not animated as live.</div>` : ""}
          </div>
        `;
        popupRef.current?.remove();
        popupRef.current = new maplibregl.Popup({ offset: 12 })
          .setLngLat(coords)
          .setHTML(html)
          .addTo(map);
      });

      map.on("mouseenter", "rw-vehicles-dot", () => {
        if (!pickModeRef.current) map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "rw-vehicles-dot", () => {
        map.getCanvas().style.cursor = pickModeRef.current ? "crosshair" : "";
      });

      // Stop popups
      map.on("click", "rw-stops-layer", (e: MapLayerMouseEvent) => {
        const feat = e.features?.[0];
        if (!feat || feat.geometry.type !== "Point") return;
        const props = feat.properties ?? {};
        const coords = feat.geometry.coordinates as [number, number];
        popupRef.current?.remove();
        popupRef.current = new maplibregl.Popup({ offset: 10 })
          .setLngLat(coords)
          .setHTML(
            `<div style="font-family:var(--font-sans);font-size:12px;"><strong style="color:#fafafa;">${escapeHtml(props.name || "Stop")}</strong><div style="color:#a1a1aa;font-size:10px;margin-top:2px;font-family:var(--font-mono);">${coords[1].toFixed(4)}, ${coords[0].toFixed(4)}</div></div>`
          )
          .addTo(map);
      });

      map.on("click", (e: MapMouseEvent) => {
        if (pickModeRef.current && onMapClickRef.current) {
          onMapClickRef.current({ lat: e.lngLat.lat, lon: e.lngLat.lng });
        }
      });

      // Run any queued data sync once sources/layers exist
      pendingApplyRef.current?.();
      pendingApplyRef.current = null;
    });

    mapRef.current = map;

    return () => {
      readyRef.current = false;
      popupRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fly smoothly when city center changes (only when no active journey bounds override)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || journeys.length > 0) return;
    map.flyTo({
      center: [center.lon, center.lat],
      zoom,
      duration: 950,
      essential: false,
      padding: { left: paddingLeft, top: 40, right: 40, bottom: 40 },
    });
  }, [center.lat, center.lon, zoom, journeys.length, paddingLeft]);

  // Sync GeoJSON data into map sources
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const applyData = () => {
      const routeSrc = map.getSource("rw-routes") as GeoJSONSource | undefined;
      const pointSrc = map.getSource("rw-points") as GeoJSONSource | undefined;
      const stopSrc = map.getSource("rw-stops") as GeoJSONSource | undefined;
      const vehSrc = map.getSource("rw-vehicles") as GeoJSONSource | undefined;
      if (!routeSrc || !pointSrc || !stopSrc || !vehSrc) return;

      const routeFeatures: Feature<LineString>[] = [];
      const pointFeatures: Feature<Point>[] = [];

      const activeId = selectedJourneyId ?? journeys[0]?.id ?? null;
      const bounds = new maplibregl.LngLatBounds();
      let hasBounds = false;

      for (const j of journeys) {
        const isActive = j.id === activeId;
        for (const leg of j.legs) {
          if (leg.geometry && leg.geometry.length >= 2) {
            routeFeatures.push({
              type: "Feature",
              properties: {
                active: isActive,
                isWalk: leg.mode === "WALK",
                color: modeColor(leg.mode),
                journeyId: j.id,
              },
              geometry: {
                type: "LineString",
                coordinates: leg.geometry,
              },
            });
            if (isActive) {
              for (const c of leg.geometry) {
                bounds.extend(c);
                hasBounds = true;
              }
            }
          }
          if (isActive && leg.role === "ride" && leg.fromCoord) {
            pointFeatures.push({
              type: "Feature",
              properties: { kind: "transfer", label: leg.fromName },
              geometry: {
                type: "Point",
                coordinates: [leg.fromCoord.lon, leg.fromCoord.lat],
              },
            });
          }
          if (isActive && leg.role === "ride" && leg.toCoord) {
            pointFeatures.push({
              type: "Feature",
              properties: { kind: "transfer", label: leg.toName },
              geometry: {
                type: "Point",
                coordinates: [leg.toCoord.lon, leg.toCoord.lat],
              },
            });
          }
        }
      }

      if (origin) {
        pointFeatures.push({
          type: "Feature",
          properties: { kind: "origin", label: origin.name ?? "Origin" },
          geometry: { type: "Point", coordinates: [origin.lon, origin.lat] },
        });
        bounds.extend([origin.lon, origin.lat]);
        hasBounds = true;
      }
      if (destination) {
        pointFeatures.push({
          type: "Feature",
          properties: { kind: "destination", label: destination.name ?? "Destination" },
          geometry: { type: "Point", coordinates: [destination.lon, destination.lat] },
        });
        bounds.extend([destination.lon, destination.lat]);
        hasBounds = true;
      }

      routeSrc.setData({ type: "FeatureCollection", features: routeFeatures });
      pointSrc.setData({ type: "FeatureCollection", features: pointFeatures });

      stopSrc.setData({
        type: "FeatureCollection",
        features: stops.map((s) => ({
          type: "Feature",
          properties: { name: s.name },
          geometry: { type: "Point", coordinates: [s.lon, s.lat] },
        })),
      });

      vehSrc.setData({
        type: "FeatureCollection",
        features: liveVehicles.map((v) => ({
          type: "Feature",
          properties: {
            busId: v.busId,
            route: v.route ?? "",
            fixAgeSeconds: v.fixAgeSeconds,
            serviceClass: v.serviceClass ?? "",
            electricVerified: v.electricVerified,
            isStale: v.isStale,
          },
          geometry: { type: "Point", coordinates: [v.lon, v.lat] },
        })),
      });

      if (hasBounds && journeys.length > 0) {
        map.fitBounds(bounds, {
          padding: {
            top: 88,
            bottom: 88,
            left: Math.max(64, paddingLeft + 48),
            right: 64,
          },
          maxZoom: 15,
          duration: 850,
          essential: false,
        });
      }
    };

    if (readyRef.current) {
      applyData();
    } else {
      pendingApplyRef.current = applyData;
    }
  }, [journeys, selectedJourneyId, origin, destination, liveVehicles, stops, paddingLeft]);

  return (
    <div
      ref={containerRef}
      className={className}
      aria-label="Interactive urban mobility map"
    />
  );
}
