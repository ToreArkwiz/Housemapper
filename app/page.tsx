"use client";

import { useEffect, useMemo, useState } from "react";
import MapCanvas from "@/components/MapCanvas";
import Legend from "@/components/Legend";
import MetricChips from "@/components/MetricChips";
import DetailSheet, { MetricRank } from "@/components/DetailSheet";
import {
  KommuneStats,
  METRICS,
  METRIC_ORDER,
  MetricId,
  quantileBreaks,
} from "@/lib/metrics";
import { fetchStats } from "@/lib/supabase";

// Local file first (git-based deploys, dev); GitHub raw as fallback for
// deployments that ship without public/ assets.
const GEO_SOURCES = [
  "/kommuner.geojson",
  "https://raw.githubusercontent.com/ToreArkwiz/Housemapper/claude/norway-house-hunting-map-25isv9/public/kommuner.geojson",
];

async function fetchBoundaries(): Promise<GeoJSON.FeatureCollection> {
  let lastError: unknown = null;
  for (const url of GEO_SOURCES) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`boundaries: ${r.status}`);
      const fc = (await r.json()) as GeoJSON.FeatureCollection;
      if (fc?.type === "FeatureCollection") return fc;
      throw new Error("boundaries: not a FeatureCollection");
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("boundaries unavailable");
}

export default function Home() {
  const [statsById, setStatsById] = useState<Map<string, KommuneStats> | null>(null);
  const [geojson, setGeojson] = useState<GeoJSON.FeatureCollection | null>(null);
  const [metricId, setMetricId] = useState<MetricId>("price");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [localScale, setLocalScale] = useState(false);
  const [visibleIds, setVisibleIds] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [geoRes, stats] = await Promise.all([
          fetchBoundaries(),
          fetchStats(),
        ]);
        if (cancelled) return;

        const byId = new Map(stats.map((s) => [s.kommune_id, s]));
        // Join stat values into feature properties so map expressions can read them.
        for (const f of geoRes.features) {
          const props = f.properties as Record<string, unknown>;
          const s = byId.get(String(props.kommunenummer));
          if (!s) continue;
          for (const id of METRIC_ORDER) {
            const v = s[METRICS[id].field];
            if (typeof v === "number") props[id] = v;
          }
        }
        setStatsById(byId);
        setGeojson(geoRes);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "failed to load data");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const metric = METRICS[metricId];

  // With local scale on, class breaks are recomputed from the municipalities
  // in view (min 8, else fall back to the national scale).
  const values = useMemo(() => {
    if (!statsById) return [];
    const collect = (ids: Iterable<KommuneStats>) => {
      const out: number[] = [];
      for (const s of ids) {
        const v = s[metric.field];
        if (typeof v === "number") out.push(v);
      }
      return out.sort((a, b) => a - b);
    };
    if (localScale && visibleIds.length > 0) {
      const visible = visibleIds
        .map((id) => statsById.get(id))
        .filter((s): s is KommuneStats => !!s);
      const local = collect(visible);
      if (local.length >= 8) return local;
    }
    return collect(statsById.values());
  }, [statsById, metric, localScale, visibleIds]);

  const { breaks, colors } = useMemo(() => {
    if (values.length === 0) return { breaks: [], colors: metric.ramp };
    const b = quantileBreaks(values, metric.ramp.length);
    // If ties collapsed some breaks, trim the ramp evenly to match.
    const colors =
      b.length === metric.ramp.length - 1
        ? metric.ramp
        : Array.from({ length: b.length + 1 }, (_, i) =>
            metric.ramp[Math.round((i * (metric.ramp.length - 1)) / Math.max(b.length, 1))]
          );
    return { breaks: b, colors };
  }, [values, metric]);

  const selected = selectedId && statsById ? statsById.get(selectedId) ?? null : null;

  const ranks = useMemo(() => {
    if (!selected || !statsById) return {};
    const out: Partial<Record<MetricId, MetricRank>> = {};
    for (const id of METRIC_ORDER) {
      const m = METRICS[id];
      const v = selected[m.field];
      if (typeof v !== "number") continue;
      const all: number[] = [];
      statsById.forEach((s) => {
        const x = s[m.field];
        if (typeof x === "number") all.push(x);
      });
      // rank 1 = "best": cheapest for price, lowest for crime, highest for school
      all.sort((a, b) => (m.higherIsBetter ? b - a : a - b));
      out[id] = { rank: all.indexOf(v) + 1, outOf: all.length };
    }
    return out;
  }, [selected, statsById]);

  const loading = !geojson && !error;

  return (
    <main className="app">
      <MapCanvas
        geojson={geojson}
        metric={metric}
        breaks={breaks}
        colors={colors}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onViewChange={setVisibleIds}
      />

      <div className="top-ui">
        <Legend
          metric={metric}
          min={values.length ? values[0] : null}
          max={values.length ? values[values.length - 1] : null}
          localScale={localScale}
          onToggleScale={() => setLocalScale((v) => !v)}
        />
      </div>

      <div className="bottom-ui">
        {selected && (
          <DetailSheet stats={selected} ranks={ranks} onClose={() => setSelectedId(null)} />
        )}
        <MetricChips active={metricId} onChange={setMetricId} />
      </div>

      {loading && (
        <div className="status-overlay">
          <div className="status-card">Loading map data…</div>
        </div>
      )}
      {error && (
        <div className="status-overlay">
          <div className="status-card">Could not load data: {error}</div>
        </div>
      )}
    </main>
  );
}
