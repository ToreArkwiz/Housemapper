-- Housemapper data ingestion, run inside the Supabase project (requires pg_net).
--
-- The three SSB StatBank tables:
--   06035: avg price per m2 for owner-occupied dwellings, by municipality,
--          dwelling type (01 detached / 02 small houses / 03 apartment blocks), year
--   08487: reported offences per 1 000 inhabitants, by municipality of offence,
--          all offence groups, two-year averages
--   12255: KOSTRA key figures for primary school, incl. average grunnskolepoeng
--
-- Step 1: request the data (pg_net is async; note the returned request ids).

create extension if not exists pg_net;

select
net.http_post(
  'https://data.ssb.no/api/v0/no/table/06035',
  '{"query":[{"code":"Region","selection":{"filter":"all","values":["*"]}},{"code":"Boligtype","selection":{"filter":"item","values":["01","02","03"]}},{"code":"ContentsCode","selection":{"filter":"item","values":["KvPris"]}},{"code":"Tid","selection":{"filter":"item","values":["2022","2023","2024"]}}],"response":{"format":"json-stat2"}}'::jsonb,
  headers := '{"Content-Type":"application/json"}'::jsonb,
  timeout_milliseconds := 30000
) as price_req,
net.http_post(
  'https://data.ssb.no/api/v0/no/table/08487',
  '{"query":[{"code":"Gjerningssted","selection":{"filter":"all","values":["*"]}},{"code":"LovbruddKrim","selection":{"filter":"item","values":["1AAAAA-9ZZZZz"]}},{"code":"ContentsCode","selection":{"filter":"item","values":["AnmLovbrPer1000"]}},{"code":"Tid","selection":{"filter":"item","values":["2024-2025"]}}],"response":{"format":"json-stat2"}}'::jsonb,
  headers := '{"Content-Type":"application/json"}'::jsonb,
  timeout_milliseconds := 30000
) as crime_req,
net.http_post(
  'https://data.ssb.no/api/v0/no/table/12255',
  '{"query":[{"code":"KOKkommuneregion0000","selection":{"filter":"all","values":["*"]}},{"code":"ContentsCode","selection":{"filter":"item","values":["KOSgrunnskolepoe0000"]}},{"code":"Tid","selection":{"filter":"item","values":["2024","2025"]}}],"response":{"format":"json-stat2"}}'::jsonb,
  headers := '{"Content-Type":"application/json"}'::jsonb,
  timeout_milliseconds := 30000
) as school_req;

-- Step 2 (after the responses arrive in net._http_response — check with
-- `select id, status_code from net._http_response`): parse & upsert.
-- Replace :price_id / :crime_id / :school_id with the ids from step 1.
-- When updating year ranges, adjust the Tid selections above and the year
-- literals / value strides below to match (JSON-stat2 value order is
-- row-major over the dimension sizes).

-- 2a. Price (dims: Region x Boligtype(3) x ContentsCode(1) x Tid(3); region stride 9)
with resp as (select content::jsonb as j from net._http_response where id = :price_id),
d as (
  select j->'dimension'->'Region'->'category'->'index' as ridx,
         j->'dimension'->'Region'->'category'->'label' as rlab,
         j->'value' as vals
  from resp
),
regions as (
  select e.key as code, e.value::int as pos, d.rlab->>e.key as label, d.vals
  from d, jsonb_each_text(d.ridx) e
  where e.key ~ '^[0-9]{4}$' and e.key <> '0000'
),
picked as (
  select code, label,
    nullif(vals->(pos*9 + 0*3 + 2), 'null'::jsonb) as house_2024,
    nullif(vals->(pos*9 + 0*3 + 1), 'null'::jsonb) as house_2023,
    nullif(vals->(pos*9 + 0*3 + 0), 'null'::jsonb) as house_2022,
    coalesce(nullif(vals->(pos*9 + 1*3 + 2), 'null'::jsonb), nullif(vals->(pos*9 + 1*3 + 1), 'null'::jsonb), nullif(vals->(pos*9 + 1*3 + 0), 'null'::jsonb)) as small,
    coalesce(nullif(vals->(pos*9 + 2*3 + 2), 'null'::jsonb), nullif(vals->(pos*9 + 2*3 + 1), 'null'::jsonb), nullif(vals->(pos*9 + 2*3 + 0), 'null'::jsonb)) as apt
  from regions
),
final as (
  select code, label,
    coalesce(house_2024, house_2023, house_2022)::text::numeric as price_house,
    case when house_2024 is not null then '2024' when house_2023 is not null then '2023' when house_2022 is not null then '2022' end as price_year,
    small::text::numeric as price_small,
    apt::text::numeric as price_apt
  from picked
  where coalesce(house_2024, house_2023, house_2022, small, apt) is not null
)
insert into public.housemapper_municipality_stats (kommune_id, name, price_per_m2, price_year, price_smallhouse_per_m2, price_apartment_per_m2)
select code, label, price_house, price_year, price_small, price_apt from final
on conflict (kommune_id) do update set
  name = excluded.name,
  price_per_m2 = excluded.price_per_m2,
  price_year = excluded.price_year,
  price_smallhouse_per_m2 = excluded.price_smallhouse_per_m2,
  price_apartment_per_m2 = excluded.price_apartment_per_m2,
  updated_at = now();

-- 2b. Crime (dims: Gjerningssted x 1 x 1 x 1; value index = region position)
with resp as (select content::jsonb as j from net._http_response where id = :crime_id),
d as (
  select j->'dimension'->'Gjerningssted'->'category'->'index' as ridx,
         j->'dimension'->'Gjerningssted'->'category'->'label' as rlab,
         j->'value' as vals
  from resp
),
regions as (
  select e.key as code, e.value::int as pos, d.rlab->>e.key as label, d.vals
  from d, jsonb_each_text(d.ridx) e
  where e.key ~ '^[0-9]{4}$' and e.key <> '0000'
),
final as (
  select code, label, nullif(vals->pos, 'null'::jsonb)::text::numeric as crime
  from regions
  where nullif(vals->pos, 'null'::jsonb) is not null
)
insert into public.housemapper_municipality_stats (kommune_id, name, crime_per_1000, crime_year)
select code, label, crime, '2024-2025' from final
on conflict (kommune_id) do update set
  crime_per_1000 = excluded.crime_per_1000,
  crime_year = excluded.crime_year,
  updated_at = now();

-- 2c. School (dims: KOKkommuneregion0000 x ContentsCode(1) x Tid(2); idx = pos*2 + t)
with resp as (select content::jsonb as j from net._http_response where id = :school_id),
d as (
  select j->'dimension'->'KOKkommuneregion0000'->'category'->'index' as ridx,
         j->'dimension'->'KOKkommuneregion0000'->'category'->'label' as rlab,
         j->'value' as vals
  from resp
),
regions as (
  select e.key as code, e.value::int as pos, d.rlab->>e.key as label, d.vals
  from d, jsonb_each_text(d.ridx) e
  where e.key ~ '^[0-9]{4}$' and e.key <> '0000'
),
picked as (
  select code, label,
    nullif(vals->(pos*2 + 1), 'null'::jsonb) as y2025,
    nullif(vals->(pos*2 + 0), 'null'::jsonb) as y2024
  from regions
),
final as (
  select code, label,
    coalesce(y2025, y2024)::text::numeric as pts,
    case when y2025 is not null then '2025' else '2024' end as yr
  from picked
  where coalesce(y2025, y2024) is not null
    and coalesce(y2025, y2024)::text::numeric > 0
)
insert into public.housemapper_municipality_stats (kommune_id, name, school_points, school_year)
select code, label, pts, yr from final
on conflict (kommune_id) do update set
  school_points = excluded.school_points,
  school_year = excluded.school_year,
  updated_at = now();

-- Step 3: drop rows for expired municipality codes (crime covers all current 357).
delete from public.housemapper_municipality_stats where crime_per_1000 is null;
