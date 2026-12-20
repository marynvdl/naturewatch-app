-- Stats Ledger task 05: the sources, sprouts, method and stats of the first ledger run,
-- sprout_sources, stat_run_issues, and cropland percent derived in the reads.
-- naturewatch-analysis stats/run.py writes the rows and sets the selections. Nothing here
-- changes what the app shows until that run is loaded.

-- Licences and sources -------------------------------------------------------------

insert into public.licences (id, title, url, requires_attribution, share_alike, allows_commercial)
values (
  'cdla-permissive-2.0',
  'Community Data License Agreement Permissive 2.0',
  'https://cdla.dev/permissive-2-0/',
  true, false, true
);

insert into public.sources (
  id, source_kind, title, publisher, url, doi, authors, published_year, citation, licence_id
) values
  (
    'hansen-gfc',
    'dataset',
    'Global Forest Change GFC-2025-v1.13',
    'University of Maryland, Google, USGS and NASA',
    'https://glad.earthengine.app/view/global-forest-change',
    '10.1126/science.1244693',
    'Hansen et al.',
    2026,
    'Hansen, M. C., P. V. Potapov, R. Moore, M. Hancher, S. A. Turubanova, A. Tyukavina, D. Thau, S. V. Stehman, S. J. Goetz, T. R. Loveland, A. Kommareddy, A. Egorov, L. Chini, C. O. Justice, and J. R. G. Townshend. 2013. High-Resolution Global Maps of 21st-Century Forest Cover Change. Science 342 (15 November): 850-53. Source: Hansen/UMD/Google/USGS/NASA',
    'cc-by-4.0'
  ),
  (
    'google-open-buildings-temporal',
    'dataset',
    'Google Open Buildings 2.5D Temporal',
    'Google Research',
    'https://sites.research.google/open-buildings/',
    null, null, null,
    'Google Open Buildings 2.5D Temporal, v1, building presence 2023',
    'cc-by-4.0'
  ),
  (
    'microsoft-tempo',
    'dataset',
    'Microsoft TEMPO global building density',
    'Microsoft',
    'https://github.com/microsoft/buildings',
    null, null, null,
    'Microsoft TEMPO global building density, 2023 Q4',
    'cdla-permissive-2.0'
  ),
  (
    'tang-werner-mines',
    'dataset',
    'Global mining footprint mapped from high-resolution satellite imagery',
    'Tang and Werner',
    'https://doi.org/10.5281/zenodo.7894216',
    '10.1038/s43247-023-00805-6',
    'Tang and Werner',
    2023,
    'Tang and Werner 2023 (doi:10.1038/s43247-023-00805-6)',
    'cc-by-4.0'
  ),
  (
    'xu-surface-mining',
    'dataset',
    'Global Surface Mining and Land Reclamation of Time Series from 1985–2022, version 3',
    'Xu et al.',
    'https://doi.org/10.5281/zenodo.22922125',
    '10.5194/essd-18-6293-2026',
    'Xu et al.',
    2026,
    'Xu et al. 2026 (doi:10.5194/essd-18-6293-2026)',
    'cc-by-4.0'
  ),
  (
    'gem-oil-infrastructure',
    'dataset',
    'Global Oil Infrastructure Tracker, June 2026',
    'Global Energy Monitor',
    'https://globalenergymonitor.org/projects/global-oil-infrastructure-tracker/',
    null, null, 2026,
    'Global Energy Monitor, Global Oil Infrastructure Tracker, June 2026',
    'cc-by-4.0'
  ),
  (
    'gem-gas-infrastructure',
    'dataset',
    'Global Gas Infrastructure Tracker, October 2026',
    'Global Energy Monitor',
    'https://globalenergymonitor.org/projects/global-gas-infrastructure-tracker/',
    null, null, 2026,
    'Global Energy Monitor, Global Gas Infrastructure Tracker, October 2026',
    'cc-by-4.0'
  ),
  (
    'ogim',
    'dataset',
    'Oil and Gas Infrastructure Mapping database (OGIM) v3.1',
    'Environmental Defense Fund and MethaneSAT',
    'https://doi.org/10.5281/zenodo.24505991',
    null,
    'O''Brien et al.; Omara et al.',
    2026,
    'OGIM v3.1, Environmental Defense Fund and MethaneSAT (O''Brien et al. 2026; Omara et al. 2023)',
    'cc-by-4.0'
  );

-- sprout_sources --------------------------------------------------------------------

create table public.sprout_sources (
  sprout_id text not null references public.sprouts (id) on update cascade on delete cascade,
  source_id text not null references public.sources (id),
  source_release_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (sprout_id, source_id),
  constraint sprout_sources_source_release_fkey
    foreign key (source_release_id, source_id)
    references public.source_releases (id, source_id)
);

comment on table public.sprout_sources is
  'Every source a sprout is made from. The recipe and the STAC collection carry the full credit.';

insert into public.sprout_sources (sprout_id, source_id, source_release_id)
select id, source_id, source_release_id from public.sprouts;

alter table public.sprouts drop constraint sprouts_source_release_fkey;
alter table public.sprouts drop column source_id;
alter table public.sprouts drop column source_release_id;

-- Hansen is read from its seed, which has no STAC collection.
alter table public.sprouts alter column stac_href drop not null;
comment on column public.sprouts.stac_href is
  'The STAC collection beside the sprout raster. Null for a seed read as it is published (Hansen).';

create trigger sprout_sources_set_updated_at
  before update on public.sprout_sources
  for each row execute function public.set_updated_at();

alter table public.sprout_sources enable row level security;
create policy sprout_sources_select on public.sprout_sources
  for select to anon, authenticated using (true);
revoke all on table public.sprout_sources from public, anon, authenticated;
grant select on table public.sprout_sources to anon, authenticated;
grant select, insert, update, delete on table public.sprout_sources to service_role;

-- The sprouts of the ledger -----------------------------------------------------------

insert into public.sprouts (id, title, period_start, period_end, stac_href)
select
  format('cropland-%s-v2', year),
  format('GLAD annual cropland %s', year),
  make_date(year, 1, 1),
  make_date(year, 12, 31),
  format('gs://nature-watch-bucket/sprouts/cropland/%s/v2/collection.json', year)
from generate_series(2015, 2024) as year;

insert into public.sprouts (id, title, period_start, period_end, stac_href) values
  ('buildings-2023-v2', 'Buildings 2023', date '2023-01-01', date '2023-12-31',
   'gs://nature-watch-bucket/sprouts/buildings/2023/v2/collection.json'),
  ('roads-2026-10-v1', 'Overture roads, release 2026-10-21.0', date '2026-10-21', date '2026-10-21',
   'gs://nature-watch-bucket/sprouts/roads/2026-10/v1/collection.json'),
  ('railways-2026-10-v1', 'Overture railways, release 2026-10-21.0', date '2026-10-21', date '2026-10-21',
   'gs://nature-watch-bucket/sprouts/railways/2026-10/v1/collection.json'),
  ('power-lines-2026-10-v1', 'Overture power lines, release 2026-10-21.0', date '2026-10-21', date '2026-10-21',
   'gs://nature-watch-bucket/sprouts/power-lines/2026-10/v1/collection.json'),
  ('power-sites-2026-10-v1', 'Overture power sites, release 2026-10-21.0', date '2026-10-21', date '2026-10-21',
   'gs://nature-watch-bucket/sprouts/power-sites/2026-10/v1/collection.json'),
  ('water-works-2026-10-v1', 'Overture water works, release 2026-10-21.0', date '2026-10-21', date '2026-10-21',
   'gs://nature-watch-bucket/sprouts/water-works/2026-10/v1/collection.json'),
  ('dams-2026-10-v3', 'Dams and reservoirs, Global Dam Watch v1.0 and Overture release 2026-10-21.0',
   date '2024-07-25', date '2026-10-21',
   'gs://nature-watch-bucket/sprouts/dams/2026-10/v3/collection.json'),
  ('mines-2026-10-v1', 'Mine and quarry footprints, Tang and Werner 2023, Xu et al. 2026 and Overture release 2026-10-21.0',
   date '1985-01-01', date '2026-10-21',
   'gs://nature-watch-bucket/sprouts/mines/2026-10/v1/collection.json'),
  ('pipelines-2026-10-v1', 'Oil and gas pipelines, Global Energy Monitor 2026, OGIM v3.1 and Overture release 2026-10-21.0',
   date '2026-11-24', date '2026-11-24',
   'gs://nature-watch-bucket/sprouts/pipelines/2026-10/v1/collection.json'),
  ('oil-gas-sites-2026-10-v1', 'Oil and gas wells and facilities, OGIM v3.1 and Global Energy Monitor 2026',
   date '2026-11-24', date '2026-11-24',
   'gs://nature-watch-bucket/sprouts/oil-gas-sites/2026-10/v1/collection.json'),
  ('hansen-gfc-2025-v1', 'Tree loss 2001-2025', date '2001-01-01', date '2025-12-31', null);

insert into public.sprout_sources (sprout_id, source_id)
select format('cropland-%s-v2', year), 'glad-annual-cropland'
from generate_series(2015, 2024) as year;

insert into public.sprout_sources (sprout_id, source_id) values
  ('buildings-2023-v2', 'google-open-buildings-temporal'),
  ('buildings-2023-v2', 'microsoft-tempo'),
  ('roads-2026-10-v1', 'openstreetmap'),
  ('railways-2026-10-v1', 'openstreetmap'),
  ('power-lines-2026-10-v1', 'openstreetmap'),
  ('power-sites-2026-10-v1', 'openstreetmap'),
  ('water-works-2026-10-v1', 'openstreetmap'),
  ('dams-2026-10-v3', 'global-dam-watch'),
  ('dams-2026-10-v3', 'openstreetmap'),
  ('mines-2026-10-v1', 'tang-werner-mines'),
  ('mines-2026-10-v1', 'xu-surface-mining'),
  ('mines-2026-10-v1', 'openstreetmap'),
  ('pipelines-2026-10-v1', 'gem-oil-infrastructure'),
  ('pipelines-2026-10-v1', 'gem-gas-infrastructure'),
  ('pipelines-2026-10-v1', 'ogim'),
  ('pipelines-2026-10-v1', 'openstreetmap'),
  ('oil-gas-sites-2026-10-v1', 'ogim'),
  ('oil-gas-sites-2026-10-v1', 'gem-gas-infrastructure'),
  ('hansen-gfc-2025-v1', 'hansen-gfc');

-- The method ----------------------------------------------------------------------------

insert into public.stat_methods (id, summary) values (
  'area-weighted-ledger-v1',
  $summary$The sum over the boundary of each sprout pixel's WGS84 spheroidal area times the fraction of the pixel inside the boundary times the pixel's weight for the stat: 1 when the pixel is of the kind counted, 0 when not, and the building share for built area. Each sprout is first tallied once onto cells of 0.01 degrees (40 by 40 pixels) on the sprout grid, stored as float32 km2. A cell wholly inside the boundary adds its tally. A cell the edge crosses is counted again at full resolution, as area-weighted-spheroid-v1 does, so the result is exact within the float32 rounding of the tallies. Each place is counted alone, and ground shared by two places is kept in both. Cropland applies the approved remove corrections of its year from snapshot corrections/cropland/2026-12-16; mines applies every approved mines correction from snapshot corrections/mines/2026-12-19, add as mine and remove as not, remove winning. Tree loss counts pixels with treecover2000 of at least 10 percent. Valid area leaves out nodata and pixels outside the sprout. Values are stored in km2 at full precision; percentages are derived in the reads.$summary$
);

-- The stats -----------------------------------------------------------------------------

insert into public.stats (id, title, unit, denominator_stat_id, description) values
  ('crops_valid_area', 'Cropland valid area', 'km2', null,
   'Area of the cropland sprout''s pixels that are cropland or not cropland, leaving out nodata, in km2.'),
  ('built_area', 'Built area', 'km2', null,
   'Sum of each Buildings pixel''s building share times its area, in km2.'),
  ('built_valid_area', 'Buildings valid area', 'km2', null,
   'Area of the Buildings sprout''s pixels that are not nodata, in km2.'),
  ('mines_area', 'Mine area', 'km2', null,
   'Area of the mines sprout''s pixels marked as a mine by any source or an add correction, and not cleared by a remove correction, in km2.'),
  ('pipelines_area', 'Pipeline area', 'km2', null,
   'Area of the pipelines sprout''s pixels a pipeline of any source crosses, in km2. A line marks the pixels it is drawn on, so this is an area, not a length.'),
  ('tree_loss_area', 'Tree cover loss', 'km2', null,
   'Area of pixels where Hansen GFC maps tree cover loss in the period''s year and tree cover in 2000 was at least 10 percent, in km2. Mapped loss, not an area estimate.');

insert into public.stats (id, title, unit, denominator_stat_id, description)
select
  format('%s_%s_area', theme, replace(kind, '-', '_')),
  format('%s: %s', title, replace(kind, '_', ' ')),
  'km2',
  null,
  format('Area of the %s sprout''s pixels whose %s is %s, in km2. A line or a point marks the pixels it is drawn on, so this is an area, not a length or a count.',
         sprout, field, kind)
from (values
  ('roads', 'Roads', 'roads', 'level', array['track', 'minor', 'main', 'major']),
  ('railways', 'Railways', 'railways', 'status', array['abandoned', 'disused', 'working']),
  ('power_lines', 'Power lines', 'power lines', 'voltage',
   array['distribution', 'sub-transmission', 'transmission', 'extra-high']),
  ('power_sites', 'Power sites', 'power sites', 'source',
   array['substation', 'storage', 'other', 'solar', 'wind', 'hydro', 'bio_waste', 'nuclear', 'fossil', 'coal']),
  ('water_works', 'Water works', 'water works', 'kind', array['canal', 'weir', 'pipeline', 'wastewater']),
  ('dams', 'Dams', 'dams', 'kind', array['reservoir', 'dam']),
  ('oil_gas_sites', 'Oil and gas sites', 'oil and gas sites', 'kind',
   array['refinery', 'lng', 'processing', 'compressor', 'terminal', 'platform', 'station',
         'injection', 'tank_battery', 'flare', 'well'])
) as themes (theme, title, sprout, field, kinds)
cross join lateral unnest(kinds) as kind;

update public.stats
set denominator_stat_id = 'crops_valid_area',
    description = 'Cropland area as a percentage of the valid area: the pixels that are cropland or not cropland, leaving out nodata. 0 when the valid area is 0. Derived in place_stats_preferred from crops_area and crops_valid_area of the same sprout; the 22 October 2026 run stored it.'
where id = 'crops_percent';

-- stat_run_issues -----------------------------------------------------------------------

create table public.stat_run_issues (
  id uuid primary key default gen_random_uuid(),
  stat_run_id uuid not null references public.stat_runs (id),
  boundary_id uuid not null references public.place_boundaries (id),
  outcome text not null,
  reason text not null,
  created_at timestamptz not null default now(),
  constraint stat_run_issues_outcome_check check (outcome in ('failed', 'skipped')),
  constraint stat_run_issues_run_boundary_key unique (stat_run_id, boundary_id)
);

comment on table public.stat_run_issues is
  'A boundary a run selected but could not count (failed) or left out (skipped). Only problems are stored.';

alter table public.stat_run_issues enable row level security;
create policy stat_run_issues_select on public.stat_run_issues
  for select to anon, authenticated using (true);
revoke all on table public.stat_run_issues from public, anon, authenticated, service_role;
grant select on table public.stat_run_issues to anon, authenticated;
grant select, insert on table public.stat_run_issues to service_role;

-- Cropland percent, derived in the reads ----------------------------------------------
-- place_stats_selected is the old place_stats_preferred. place_stats_preferred adds a
-- crops_percent row wherever crops_area and crops_valid_area of one sprout are shown.
-- The ledger run stores no crops_percent, and its load removes the 2024 selection of
-- the stored ones, so a place has one crops_percent a period.

create view public.place_stats_selected
with (security_invoker = true)
as
select distinct on (s.boundary_id, s.stat_id, s.period_start)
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
order by s.boundary_id, s.stat_id, s.period_start, s.calculated_at desc;

comment on view public.place_stats_selected is
  'The stored value the app shows: current boundary, selected sprout and method, a successful or partial run, latest calculated_at.';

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
  on valid.boundary_id = area.boundary_id
  and valid.period_start = area.period_start
  and valid.sprout_id = area.sprout_id
  and valid.stat_id = 'crops_valid_area'
where area.stat_id = 'crops_area';

comment on view public.place_stats_preferred is
  'The value the app shows: the stored values of place_stats_selected, and crops_percent derived from crops_area and crops_valid_area of one sprout.';

create or replace view public.place_crops_percent
with (security_invoker = true)
as
select preferred.place_id, preferred.value as percent
from public.place_stats_preferred as preferred
where preferred.stat_id = 'crops_percent'
  and preferred.period_start = date '2024-01-01';

comment on view public.place_crops_percent is
  'Cropland percent in 2024 per place, from place_stats_preferred. Its sprout and method are in stat_selections.';

revoke all on table public.place_stats_selected from public, anon, authenticated;
grant select on table public.place_stats_selected to anon, authenticated, service_role;
