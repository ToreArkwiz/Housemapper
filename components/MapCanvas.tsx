"use client";

import { useEffect, useRef } from "react";
import maplibregl, { Map as MLMap, ExpressionSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { MetricDef, NO_DATA_COLOR } from "@/lib/metrics";

const NORWAY_BOUNDS: [[number, number], [number, number]] = [
  [3.6, 57.6],
  [31.8, 71.4],
];

interface Props {
  geojson: GeoJSON.FeatureCollection | null;
  metric: MetricDef;
  breaks: number[];
  colors: string[];
  selectedId: string | null;
  onSelect: (kommuneId: string | null) => void;
  /** Reports which municipalities are currently visible (fires on moveend). */
  onViewChange?: (kommuneIds: string[]) => void;
}

function fillColorExpression(
  field: string,
  breaks: number[],
  colors: string[]
): ExpressionSpecification {
  const expr: unknown[] = ["step", ["get", field], colors[0]];
  breaks.forEach((b, i) => {
    expr.push(b, colors[i + 1]);
  });
  return expr as ExpressionSpecification;
}

export default function MapCanvas({
  geojson,
  metric,
  breaks,
  colors,
  selectedId,
  onSelect,
  onViewChange,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const layersReadyRef = useRef(false);
  // Latest metric/breaks for the deferred layer setup after data + style load.
  const paintRef = useRef({ metric, breaks, colors });
  paintRef.current = { metric, breaks, colors };
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onViewChangeRef = useRef(onViewChange);
  onViewChangeRef.current = onViewChange;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            maxzoom: 19,
            attribution: "© OpenStreetMap contributors",
          },
        },
        layers: [{ id: "osm", type: "raster", source: "osm" }],
      },
      bounds: NORWAY_BOUNDS,
      fitBoundsOptions: { padding: 12 },
      minZoom: 3.2,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    // Exposed for debugging/tests.
    (window as unknown as { __hm_map?: MLMap }).__hm_map = map;

    map.addControl(
      new maplibregl.GeolocateControl({
        positionOptions: { enableHighAccuracy: true },
        trackUserLocation: true,
      }),
      "top-right"
    );

    map.touchPitch.disable();

    // Slightly dim the light OSM tiles when the UI is in dark mode.
    const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTileMood = () => {
      if (!map.getLayer("osm")) return;
      map.setPaintProperty("osm", "raster-brightness-max", darkQuery.matches ? 0.82 : 1);
      map.setPaintProperty("osm", "raster-saturation", darkQuery.matches ? -0.35 : -0.1);
    };
    map.on("load", applyTileMood);
    darkQuery.addEventListener("change", applyTileMood);

    let lastViewKey = "";
    const reportView = () => {
      if (!layersReadyRef.current || !onViewChangeRef.current) return;
      const feats = map.queryRenderedFeatures(undefined, {
        layers: ["kommuner-fill", "kommuner-nodata"],
      });
      const ids = new Set<string>();
      for (const f of feats) {
        const id = f.properties?.kommunenummer;
        if (id) ids.add(String(id));
      }
      const sorted = [...ids].sort();
      const key = sorted.join(",");
      if (key === lastViewKey) return;
      lastViewKey = key;
      onViewChangeRef.current(sorted);
    };
    map.on("moveend", reportView);
    map.on("idle", reportView);

    const handleClick = (e: maplibregl.MapMouseEvent) => {
      if (!layersReadyRef.current) return;
      const hits = map.queryRenderedFeatures(e.point, {
        layers: ["kommuner-fill", "kommuner-nodata"],
      });
      if (hits.length > 0) {
        onSelectRef.current(String(hits[0].properties?.kommunenummer ?? ""));
      } else {
        onSelectRef.current(null);
      }
    };
    map.on("click", handleClick);

    return () => {
      darkQuery.removeEventListener("change", applyTileMood);
      map.remove();
      mapRef.current = null;
      layersReadyRef.current = false;
    };
  }, []);

  // Add the choropleth once both the style and the joined data are ready.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geojson || layersReadyRef.current) return;

    const addLayers = () => {
      if (layersReadyRef.current || !mapRef.current) return;
      const { metric: m, breaks: b, colors: c } = paintRef.current;

      map.addSource("kommuner", { type: "geojson", data: geojson });

      map.addLayer({
        id: "kommuner-fill",
        type: "fill",
        source: "kommuner",
        filter: ["has", m.id],
        paint: {
          "fill-color": fillColorExpression(m.id, b, c),
          "fill-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            5, 0.72,
            9, 0.55,
            12, 0.38,
          ],
        },
      });

      map.addLayer({
        id: "kommuner-nodata",
        type: "fill",
        source: "kommuner",
        filter: ["!", ["has", m.id]],
        paint: { "fill-color": NO_DATA_COLOR, "fill-opacity": 0.18 },
      });

      map.addLayer({
        id: "kommuner-line",
        type: "line",
        source: "kommuner",
        paint: {
          "line-color": "rgba(40,40,40,0.45)",
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 0.4, 10, 1.4],
        },
      });

      map.addLayer({
        id: "kommuner-selected",
        type: "line",
        source: "kommuner",
        filter: ["==", ["get", "kommunenummer"], ""],
        paint: {
          "line-color": "#0b0b0b",
          "line-width": 3,
        },
      });

      layersReadyRef.current = true;
    };

    if (map.isStyleLoaded()) addLayers();
    else map.once("load", addLayers);
  }, [geojson]);

  // Metric switching: repaint + refilter existing layers.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !layersReadyRef.current) return;
    map.setPaintProperty(
      "kommuner-fill",
      "fill-color",
      fillColorExpression(metric.id, breaks, colors)
    );
    map.setFilter("kommuner-fill", ["has", metric.id]);
    map.setFilter("kommuner-nodata", ["!", ["has", metric.id]]);
  }, [metric, breaks, colors]);

  // Selection outline.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !layersReadyRef.current) return;
    map.setFilter("kommuner-selected", [
      "==",
      ["get", "kommunenummer"],
      selectedId ?? "",
    ]);
  }, [selectedId]);

  return <div ref={containerRef} className="map-canvas" />;
}
