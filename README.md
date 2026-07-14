# Housemapper

Mobile-first map for house hunting in Norway. A full-screen OpenStreetMap view
colors every municipality by one of three statistics, switched with one thumb:

- **Price /m²** — average price per m² for detached houses (SSB table 06035;
  small-house and apartment prices shown in the detail sheet)
- **Crime** — reported offences per 1 000 inhabitants, by place of offence,
  two-year average (SSB table 08487)
- **Schools** — average grunnskolepoeng, lower-secondary leaving points
  (SSB/KOSTRA table 12255)

Tap a municipality for all its numbers, its national rank per metric, and
sub-prices for small houses / apartments.

## Architecture

- **Frontend**: Next.js + MapLibre GL JS, OSM raster tiles, deployed on Vercel.
  Municipality boundaries ship as a simplified static GeoJSON
  (`public/kommuner.geojson`, 357 municipalities, 2024+ structure, ~680 kB —
  rebuild with `npm run prepare-geojson`).
- **Stats storage**: Supabase table `housemapper_municipality_stats` in the
  "GIS Editor" project (`jwmvdzuonjkdwilrfwng`), RLS-protected with public
  read-only access. The frontend reads it via Supabase REST with the anon key.
- **Ingestion**: `supabase/ingest.sql`, run inside the Supabase project. It
  uses the `pg_net` extension to fetch SSB's StatBank API from the database
  itself and upserts the parsed JSON-stat2 responses. Re-run it any time to
  refresh data (bump the year selections first).

## Deploying

The Claude Vercel integration wasn't permitted to create a new project, so
one manual step is needed (once):

1. In Vercel: **Add New → Project → Import** `ToreArkwiz/Housemapper`.
2. Framework preset: Next.js (auto-detected). No env vars are required —
   the Supabase URL and public anon key are baked in with env overrides
   available (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
3. Deploy the `claude/norway-house-hunting-map-25isv9` branch (or merge it
   to `main` first).

## Development

```bash
npm install
npm run dev
```

Optional env overrides (defaults are baked in for the current project):

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
```

## Data notes

- Municipality codes follow the 2024+ structure (357 municipalities).
- Small municipalities often have too few detached-house sales for SSB to
  publish a price — those render as "no data" for the price metric but usually
  still have small-house or apartment figures in the detail sheet.
- School points are suppressed by SSB for a handful of very small
  municipalities.
