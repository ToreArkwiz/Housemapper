"use client";

import { KommuneStats, MetricDef, METRICS, METRIC_ORDER, formatNOK } from "@/lib/metrics";

export interface MetricRank {
  /** 1-based position when sorted from "best" (cheapest / safest / highest points) */
  rank: number;
  outOf: number;
}

interface Props {
  stats: KommuneStats;
  ranks: Partial<Record<string, MetricRank>>;
  onClose: () => void;
}

const RANK_NOUN: Record<string, string> = {
  price: "cheapest",
  crime: "lowest crime",
  school: "highest points",
  commute: "shortest commute",
};

function rankWording(metric: MetricDef, r: MetricRank): string {
  return `#${r.rank} ${RANK_NOUN[metric.id]} of ${r.outOf} municipalities`;
}

export default function DetailSheet({ stats, ranks, onClose }: Props) {
  return (
    <div className="sheet">
      <div className="sheet-head">
        <div>
          <div className="sheet-title">{stats.name}</div>
          <div className="stat-context">Municipality {stats.kommune_id}</div>
        </div>
        <button className="sheet-close" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>

      {METRIC_ORDER.map((id) => {
        const m = METRICS[id];
        const value = stats[m.field] as number | null;
        const year = stats[m.yearField] as string | null;
        const r = ranks[id];
        return (
          <div className="stat-row" key={id}>
            <div className="stat-line">
              <span className="stat-label">
                <span className="stat-dot" style={{ background: m.ramp[5] }} />
                {m.title}
              </span>
              <span className="stat-value">
                {value !== null && value !== undefined ? m.format(value) : "no data"}
              </span>
            </div>
            {value !== null && value !== undefined && r ? (
              <>
                <div className="stat-context">
                  {rankWording(m, r)}
                  {year ? ` · ${year}` : ""}
                </div>
                <div className="rank-track">
                  <div
                    className="rank-fill"
                    style={{
                      width: `${Math.max(3, (1 - (r.rank - 1) / Math.max(r.outOf - 1, 1)) * 100)}%`,
                      background: m.ramp[5],
                    }}
                  />
                </div>
              </>
            ) : (
              <div className="stat-context">
                {id === "price"
                  ? "Too few detached-house sales for a reliable figure"
                  : id === "commute"
                    ? "Only computed for southeastern Norway (within ~150 km of Oslo)"
                    : "Not published for this municipality"}
              </div>
            )}
            {id === "price" &&
              (stats.price_smallhouse_per_m2 || stats.price_apartment_per_m2) && (
                <div className="stat-sub">
                  {stats.price_smallhouse_per_m2
                    ? `Small houses: ${formatNOK(stats.price_smallhouse_per_m2)}/m²`
                    : ""}
                  {stats.price_smallhouse_per_m2 && stats.price_apartment_per_m2 ? " · " : ""}
                  {stats.price_apartment_per_m2
                    ? `Apartments: ${formatNOK(stats.price_apartment_per_m2)}/m²`
                    : ""}
                </div>
              )}
          </div>
        );
      })}
    </div>
  );
}
