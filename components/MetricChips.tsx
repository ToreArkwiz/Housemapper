"use client";

import { METRICS, METRIC_ORDER, MetricId } from "@/lib/metrics";

interface Props {
  active: MetricId;
  onChange: (id: MetricId) => void;
}

export default function MetricChips({ active, onChange }: Props) {
  return (
    <div className="chips" role="tablist" aria-label="Statistic">
      {METRIC_ORDER.map((id) => {
        const m = METRICS[id];
        const isActive = id === active;
        return (
          <button
            key={id}
            role="tab"
            aria-selected={isActive}
            className={`chip${isActive ? " active" : ""}`}
            style={isActive ? { background: m.ramp[5] } : undefined}
            onClick={() => onChange(id)}
          >
            {m.chip}
          </button>
        );
      })}
    </div>
  );
}
