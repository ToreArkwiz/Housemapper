export type MetricId = "price" | "crime" | "school" | "commute";

export interface KommuneStats {
  kommune_id: string;
  name: string;
  price_per_m2: number | null;
  price_year: string | null;
  price_smallhouse_per_m2: number | null;
  price_apartment_per_m2: number | null;
  crime_per_1000: number | null;
  crime_year: string | null;
  school_points: number | null;
  school_year: string | null;
  commute_min_oslo: number | null;
  commute_year: string | null;
}

export interface MetricDef {
  id: MetricId;
  chip: string;
  title: string;
  field: keyof KommuneStats;
  yearField: keyof KommuneStats;
  /** 7-step sequential ramp, light -> dark = low -> high value */
  ramp: string[];
  /** what a HIGH (dark) value means, for the legend */
  highLabel: string;
  lowLabel: string;
  /** true when a high value is desirable (flips rank wording) */
  higherIsBetter: boolean;
  unit: string;
  source: string;
  format: (v: number) => string;
}

const nbNumber = new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 0 });
const nbDecimal = new Intl.NumberFormat("nb-NO", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export const formatNOK = (v: number) => `${nbNumber.format(v)} kr`;

/* Sequential single-hue ramps (light -> dark), monotone lightness.
   Blues: reference palette steps 100/200/300/400/500/600/700.
   Reds & Greens: ColorBrewer 7-class single-hue scales. */
const BLUES = ["#cde2fb", "#9ec5f4", "#6da7ec", "#3987e5", "#256abf", "#184f95", "#0d366b"];
const REDS = ["#fee5d9", "#fcbba1", "#fc9272", "#fb6a4a", "#ef3b2c", "#cb181d", "#99000d"];
const GREENS = ["#edf8e9", "#c7e9c0", "#a1d99b", "#74c476", "#41ab5d", "#238b45", "#005a32"];
const PURPLES = ["#f2f0f7", "#dadaeb", "#bcbddc", "#9e9ac8", "#807dba", "#6a51a3", "#4a1486"];

export const NO_DATA_COLOR = "#b8b6ae";

export const METRICS: Record<MetricId, MetricDef> = {
  price: {
    id: "price",
    chip: "Price /m²",
    title: "Price per m² — detached houses",
    field: "price_per_m2",
    yearField: "price_year",
    ramp: BLUES,
    lowLabel: "cheaper",
    highLabel: "pricier",
    higherIsBetter: false,
    unit: "kr/m²",
    source: "SSB table 06035 (eneboliger)",
    format: (v) => `${nbNumber.format(v)} kr/m²`,
  },
  crime: {
    id: "crime",
    chip: "Crime",
    title: "Reported offences per 1 000 inhabitants",
    field: "crime_per_1000",
    yearField: "crime_year",
    ramp: REDS,
    lowLabel: "less crime",
    highLabel: "more crime",
    higherIsBetter: false,
    unit: "per 1 000",
    source: "SSB table 08487 (two-year average, by place of offence)",
    format: (v) => `${nbDecimal.format(v)} /1000`,
  },
  school: {
    id: "school",
    chip: "Schools",
    title: "School quality — grunnskolepoeng",
    field: "school_points",
    yearField: "school_year",
    ramp: GREENS,
    lowLabel: "lower points",
    highLabel: "higher points",
    higherIsBetter: true,
    unit: "points (10th grade, max ~60)",
    source: "SSB/KOSTRA table 12255 (avg. grunnskolepoeng)",
    format: (v) => `${nbDecimal.format(v)} pts`,
  },
  commute: {
    id: "commute",
    chip: "Commute",
    title: "Transit time to Oslo S",
    field: "commute_min_oslo",
    yearField: "commute_year",
    ramp: PURPLES,
    lowLabel: "shorter",
    highLabel: "longer",
    higherIsBetter: false,
    unit: "minutes",
    source: "Entur journey planner — fastest transit from the main town, weekday ~07:30",
    format: (v) => `${Math.round(v)} min`,
  },
};

export const METRIC_ORDER: MetricId[] = ["price", "crime", "school", "commute"];

/** Quantile class breaks: returns (ramp.length - 1) inner break values. */
export function quantileBreaks(values: number[], classes: number): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const breaks: number[] = [];
  for (let i = 1; i < classes; i++) {
    const idx = (sorted.length - 1) * (i / classes);
    const lo = Math.floor(idx);
    const frac = idx - lo;
    const v = sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * frac;
    breaks.push(v);
  }
  // deduplicate (quantiles can collide on tied data)
  return breaks.filter((v, i, a) => i === 0 || v > a[i - 1]);
}
