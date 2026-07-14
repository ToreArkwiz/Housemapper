import type { KommuneStats } from "./metrics";

// The publishable (anon) key is safe to expose in the client; row-level
// security limits it to read-only access on the stats table.
const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://jwmvdzuonjkdwilrfwng.supabase.co";
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp3bXZkenVvbmprZHdpbHJmd25nIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU0OTIzNTEsImV4cCI6MjA5MTA2ODM1MX0.H_1osCgRJp8h-8rnYmCi3Lj7PxnqYTlHyqekMZ_pcqM";

export async function fetchStats(): Promise<KommuneStats[]> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/housemapper_municipality_stats?select=*`,
    {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
    }
  );
  if (!res.ok) {
    throw new Error(`Stats request failed: ${res.status}`);
  }
  const rows: KommuneStats[] = await res.json();
  return rows.map((r) => ({
    ...r,
    price_per_m2: r.price_per_m2 === null ? null : Number(r.price_per_m2),
    price_smallhouse_per_m2:
      r.price_smallhouse_per_m2 === null ? null : Number(r.price_smallhouse_per_m2),
    price_apartment_per_m2:
      r.price_apartment_per_m2 === null ? null : Number(r.price_apartment_per_m2),
    crime_per_1000: r.crime_per_1000 === null ? null : Number(r.crime_per_1000),
    school_points: r.school_points === null ? null : Number(r.school_points),
    commute_min_oslo:
      r.commute_min_oslo === null || r.commute_min_oslo === undefined
        ? null
        : Number(r.commute_min_oslo),
    commute_year: r.commute_year ?? null,
  }));
}
