-- Applied to Supabase project jwmvdzuonjkdwilrfwng ("GIS Editor") as migrations
-- housemapper_municipality_stats + housemapper_price_by_dwelling_type.

create table if not exists public.housemapper_municipality_stats (
  kommune_id text primary key,
  name text not null,
  price_per_m2 numeric,
  price_year text,
  price_smallhouse_per_m2 numeric,
  price_apartment_per_m2 numeric,
  crime_per_1000 numeric,
  crime_year text,
  school_points numeric,
  school_year text,
  updated_at timestamptz not null default now()
);

comment on table public.housemapper_municipality_stats is
  'Housemapper app: per-municipality statistics (price per m2 from SSB, reported offences per 1000 inhabitants from SSB, grunnskolepoeng from SSB/Udir).';
comment on column public.housemapper_municipality_stats.price_per_m2 is 'Avg price per m2, detached houses (eneboliger), SSB 06035';
comment on column public.housemapper_municipality_stats.price_smallhouse_per_m2 is 'Avg price per m2, small houses (smaahus), SSB 06035';
comment on column public.housemapper_municipality_stats.price_apartment_per_m2 is 'Avg price per m2, apartment blocks (blokkleiligheter), SSB 06035';

alter table public.housemapper_municipality_stats enable row level security;

create policy "housemapper public read"
  on public.housemapper_municipality_stats
  for select
  using (true);
