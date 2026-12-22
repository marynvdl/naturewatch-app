-- Stats Ledger task 05: the list's cropland percent as a materialized view.
--
-- Through place_stats_preferred, the 2024 percent of 51,000 places read about 100,000
-- scattered place_stats pages a call (69 s), and the list joins it on every read. The
-- percent stays derived from crops_area and crops_valid_area; the list reads a copy,
-- refreshed by the load. The profile keeps reading place_stats_preferred.

drop view public.place_crops_percent;

create materialized view public.place_crops_percent
as
select preferred.place_id, preferred.value as percent
from public.place_stats_preferred as preferred
where preferred.stat_id = 'crops_percent'
  and preferred.period_start = date '2024-01-01';

-- One percent a place. A refresh fails if two selections both give a place a percent.
create unique index place_crops_percent_place_id_key
  on public.place_crops_percent (place_id);

comment on materialized view public.place_crops_percent is
  'Cropland percent in 2024 per place, from place_stats_preferred, for the list reads. Refreshed by refresh_place_crops_percent(), which the stats load calls; a change to the cropland selections, a run''s status or a current boundary shows here after the next refresh.';

revoke all on table public.place_crops_percent from public, anon, authenticated;
grant select on table public.place_crops_percent to anon, authenticated, service_role;

create function public.refresh_place_crops_percent()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  refresh materialized view concurrently public.place_crops_percent;
end;
$$;

comment on function public.refresh_place_crops_percent() is
  'Refreshes place_crops_percent without blocking its readers. Call it after changing the cropland stats or their selections.';

revoke all on function public.refresh_place_crops_percent() from public, anon, authenticated;
grant execute on function public.refresh_place_crops_percent() to service_role;
