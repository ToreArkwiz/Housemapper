-- Housemapper commute-time refresh (transit minutes to Oslo S).
--
-- Origins live in public.housemapper_commute_origins (code, name, lon, lat):
-- one representative point per municipality within ~150 km of Oslo — its main
-- town, geocoded with the Entur geocoder and validated against the municipality
-- bounds. Rebuild them only if the municipal structure changes.
--
-- Step 1: fire one Entur JourneyPlanner query per origin (pg_net, async).
-- Adjust dateTime to an upcoming ordinary weekday ~07:30 local time.

create table if not exists public.housemapper_commute_trips (code text primary key, req bigint);
truncate public.housemapper_commute_trips;
insert into public.housemapper_commute_trips
select o.code,
  net.http_post(
    'https://api.entur.io/journey-planner/v3/graphql',
    jsonb_build_object('query',
      format('{trip(from:{coordinates:{latitude:%s,longitude:%s}},to:{place:"NSR:StopPlace:337",name:"Oslo S"},numTripPatterns:5,dateTime:"2026-07-20T07:30:00+02:00",searchWindow:600){tripPatterns{duration}}}',
             round(o.lat,6), round(o.lon,6))),
    headers := '{"Content-Type":"application/json","ET-Client-Name":"housemapper-personal"}'::jsonb,
    timeout_milliseconds := 30000
  )
from public.housemapper_commute_origins o;

-- Step 2 (after responses land in net._http_response): parse and upsert the
-- fastest trip per municipality, in whole minutes.

with parsed as (
  select t.code,
    (select min((p->>'duration')::numeric)
     from jsonb_array_elements((r.content::text)::jsonb->'data'->'trip'->'tripPatterns') p) as sec
  from public.housemapper_commute_trips t
  join net._http_response r on r.id = t.req
  where r.status_code = 200 and left(ltrim(r.content::text), 1) = '{'
)
update public.housemapper_municipality_stats s
set commute_min_oslo = round(p.sec/60.0, 0),
    commute_year = to_char(now(), 'Mon YYYY'),
    updated_at = now()
from parsed p
where s.kommune_id = p.code and p.sec is not null;

drop table public.housemapper_commute_trips;
