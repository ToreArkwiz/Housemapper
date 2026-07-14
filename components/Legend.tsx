"use client";

import { MetricDef } from "@/lib/metrics";

interface Props {
  metric: MetricDef;
  min: number | null;
  max: number | null;
}

export default function Legend({ metric, min, max }: Props) {
  return (
    <div className="legend">
      <div className="legend-title">{metric.title}</div>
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
