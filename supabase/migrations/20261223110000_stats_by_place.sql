-- Stats Ledger task 05: one place's stats without reading every place's.
--
-- The profile filters place_stats_preferred by place. place_stats_selected picked the
-- latest value per boundary, so the place filter could not reach place_stats, and with
-- the ledger selected one place's 2024 cropland read all 51,000 places' (over 60 s).
-- A boundary belongs to one place (place_stats_check_boundary), so leading with the
-- place changes no result and lets the filter through, to an index by place.

create index place_stats_place_idx
  on public.place_stats (place_id, stat_id, period_start);

create or replace view public.place_stats_selected
with (security_invoker = true)
as
select distinct on (s.place_id, s.boundary_id, s.stat_id, s.period_start)
  s.place_id,
  s.boundary_id,
  s.stat_id,
  s.period_start,
  s.period_end,
  s.value,
  s.sprout_id,
  s.stat_method_id,
  s.stat_run_id,
  s.calculated_at
from public.place_stats as s
join public.stat_selections as sel
  on sel.stat_id = s.stat_id
  and sel.period_start = s.period_start
  and sel.sprout_id = s.sprout_id
  and sel.stat_method_id = s.stat_method_id
join public.stat_runs as r
  on r.id = s.stat_run_id
  and r.status in ('succeeded', 'partial')
join public.place_boundaries as b
  on b.id = s.boundary_id
  and b.is_current
order by s.place_id, s.boundary_id, s.stat_id, s.period_start, s.calculated_at desc;

-- The valid area joins on the place too, so a place filter reaches both sides.
create or replace view public.place_stats_preferred
with (security_invoker = true)
as
select
  place_id, boundary_id, stat_id, period_start, period_end, value,
  sprout_id, stat_method_id, stat_run_id, calculated_at
from public.place_stats_selected
union all
select
  area.place_id,
  area.boundary_id,
  'crops_percent',
  area.period_start,
  area.period_end,
  case when valid.value > 0 then 100 * area.value / valid.value else 0 end,
  area.sprout_id,
  area.stat_method_id,
  area.stat_run_id,
  area.calculated_at
from public.place_stats_selected as area
join public.place_stats_selected as valid
  on valid.place_id = area.place_id
  and valid.boundary_id = area.boundary_id
  and valid.period_start = area.period_start
  and valid.sprout_id = area.sprout_id
  and valid.stat_id = 'crops_valid_area'
where area.stat_id = 'crops_area';
