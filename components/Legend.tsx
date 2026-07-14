"use client";

import { MetricDef } from "@/lib/metrics";

interface Props {
  metric: MetricDef;
  min: number | null;
  max: number | null;
  localScale: boolean;
  onToggleScale: () => void;
}

export default function Legend({ metric, min, max, localScale, onToggleScale }: Props) {
  return (
    <div className="legend">
      <div className="legend-head">
        <div className="legend-title">{metric.title}</div>
        <button
          className={`scale-toggle${localScale ? " active" : ""}`}
          onClick={onToggleScale}
          aria-pressed={localScale}
          title="Recompute the color scale from the municipalities currently on screen"
        >
          {localScale ? "Local scale" : "National scale"}
        </button>
      </div>
      <div className="legend-bar">
        {metric.ramp.map((c) => (
          <span key={c} style={{ background: c }} />
        ))}
      </div>
      <div className="legend-labels">
        <span>
          {min !== null ? metric.format(min) : "–"} · {metric.lowLabel}
        </span>
        <span>
          {metric.highLabel} · {max !== null ? metric.format(max) : "–"}
        </span>
      </div>
      <div className="legend-source">Source: {metric.source}</div>
    </div>
  );
}
