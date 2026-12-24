-- Stats Ledger task 10: estimate Intact from the place's area where Hansen has no land data.
--
-- The dominant pressure takes Old-growth and water from Hansen's datamask. Over the high
-- Arctic and remote oceanic islands, such as the Azores, the datamask is no data, so only
-- the pixels with a pressure are counted and Intact comes out near 0. Where the classes
-- add up to less than 90% of the counted boundary's area, Intact is that area less the
-- pressures, as a stand-in until the pressure layer is rebuilt with a second land mask
-- (the parcel's Deferred section). Sea inside such a boundary counts as Intact.
-- `estimated` says which places use the stand-in. Elsewhere the percent is unchanged.

set statement_timeout = 0;

drop materialized view public.place_intact_percent;

create materialized view public.place_intact_percent
as
with counted as (
  select
    preferred.place_id,
    preferred.boundary_id,
    preferred.period_start,
    sum(preferred.value) as total,
    coalesce(sum(preferred.value) filter (
      where preferred.stat_id in ('dominant_none_area', 'dominant_water_area')
    ), 0) as intact
  from public.place_stats_preferred as preferred
  where preferred.stat_id like 'dominant\_%' escape '\'
    -- The latest year the dominant pressure is selected for.
    and preferred.period_start = (
      select max(selection.period_start)
      from public.stat_selections as selection
      where selection.stat_id like 'dominant\_%' escape '\'
    )
  group by preferred.place_id, preferred.boundary_id, preferred.period_start
  having sum(preferred.value) > 0
)
select
  counted.place_id,
  extract(year from counted.period_start)::integer as year,
  case
    when counted.total < 0.9 * boundary.area_km2
      then 100 * greatest(boundary.area_km2 - (counted.total - counted.intact), 0) / boundary.area_km2
    else 100 * counted.intact / counted.total
  end as percent,
  counted.total < 0.9 * boundary.area_km2 as estimated
from counted
join public.place_boundaries as boundary on boundary.id = counted.boundary_id;

create unique index place_intact_percent_place_id_key
  on public.place_intact_percent (place_id);

comment on materialized view public.place_intact_percent is
  'Intact percent per place in the latest selected year of the dominant pressure: no pressure mapped and open water, of every class. Where the classes add up to less than 90% of the boundary''s area (Hansen has no land data there), the area less the pressures, and estimated is true. Refreshed by refresh_place_intact_percent(), which the dominant-pressure load calls.';

revoke all on table public.place_intact_percent from public, anon, authenticated;
grant select on table public.place_intact_percent to anon, authenticated, service_role;
