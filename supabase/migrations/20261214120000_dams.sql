-- Dam Years task 02: one row per dam with a name, a year or Global Dam Watch data.
-- The analysis build (naturewatch-analysis dams/load.py) loads the rows as the owner.
-- The map's tiles carry only dam_id, since and barrier; a click reads the row here.
-- Table in design.md §4.8.

-- Licences and sources --------------------------------------------------------------

insert into public.licences (
  id, title, url, requires_attribution, share_alike, allows_commercial
) values
  ('odbl-1.0', 'Open Data Commons Open Database License 1.0',
   'https://opendatacommons.org/licenses/odbl/1-0/', true, true, true),
  ('nlod-1.0', 'Norwegian Licence for Open Government Data 1.0',
   'https://data.norge.no/nlod/en/1.0', true, false, true)
on conflict (id) do nothing;

insert into public.sources (
  id, source_kind, title, publisher, url, doi, authors, published_year, citation, licence_id
) values
  ('global-dam-watch', 'dataset', 'Global Dam Watch database v1.0', 'Global Dam Watch',
   'https://www.globaldamwatch.org/database', '10.1038/s41597-024-03752-9',
   'Lehner, B. et al.', 2024,
   'Lehner, B. et al. (2024) The Global Dam Watch database of river barrier and reservoir information for large-scale applications. Scientific Data 11, 1069.',
   'cc-by-4.0'),
  ('openstreetmap', 'contributors', 'OpenStreetMap, through Overture Maps release 2026-10-21.0',
   'OpenStreetMap Foundation and Overture Maps Foundation', 'https://www.openstreetmap.org/copyright',
   null, null, null, '© OpenStreetMap contributors, Overture Maps Foundation', 'odbl-1.0'),
  ('dws-registered-dams', 'dataset', 'List of Registered Dams, July 2025',
   'Department of Water and Sanitation, South Africa, Dam Safety Office',
   'https://www.dws.gov.za/DSO/Publications.aspx', null, null, 2025, null, null),
  ('usace-nid', 'dataset', 'National Inventory of Dams', 'US Army Corps of Engineers',
   'https://nid.sec.usace.army.mil/', null, null, 2026, null, 'public-domain'),
  ('nve-dams', 'dataset', 'Dams and reservoirs (VassdragsreguleringVannkraft)',
   'Norges vassdrags- og energidirektorat (NVE)',
   'https://gis3.nve.no/map/rest/services/Mapservices/VassdragsreguleringVannkraft/MapServer',
   null, null, 2026, null, 'nlod-1.0');

-- Dams -----------------------------------------------------------------------------

create table public.dams (
  dam_id text primary key,
  name text,
  other_names text[] not null default '{}',
  river text,
  iso3 text,
  since integer,
  before_year integer,
  year_source text references public.sources (id),
  year_url text,
  barrier text not null default 'unknown',
  height_m numeric,
  capacity_mcm numeric,
  power_mw numeric,
  main_use text,
  operator text,
  owner text,
  wikipedia text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dams_dam_id_format check (dam_id ~ '^(gdw:[0-9]+|osm:[nwr][0-9]+)$'),
  constraint dams_iso3_format check (iso3 ~ '^[A-Z]{3}$'),
  constraint dams_one_year check (since is null or before_year is null),
  constraint dams_year_has_source
    check ((since is null and before_year is null) = (year_source is null)),
  constraint dams_since_range check (since between 1 and 2100),
  constraint dams_before_year_range check (before_year between 1 and 2100),
  constraint dams_barrier_check check (barrier in ('full', 'partial', 'offstream', 'unknown')),
  constraint dams_name_not_blank check (btrim(name) <> '')
);

comment on table public.dams is
  'One dam with a name, a year or Global Dam Watch data. A dam is its reservoir; walls and the point share its dam_id in the water tiles.';
comment on column public.dams.dam_id is
  'gdw:<GDW_ID>, else osm:<reservoir osm id>, else osm:<wall osm id>. The same id is on the dam''s tile features.';
comment on column public.dams.since is
  'Year the dam was built, from the first source in the dam-records-v1 year order that has one.';
comment on column public.dams.before_year is
  'A Global Dam Watch "built before" year (PRE_YEAR), when no source gives the year itself.';
comment on column public.dams.year_source is
  'The source of since or before_year.';
comment on column public.dams.year_url is
  'The page of this dam in its year source, when the source has one.';
comment on column public.dams.barrier is
  'full, partial (the river flows past), offstream, or unknown. The rule is in the dam-records-v1 recipe.';
comment on column public.dams.capacity_mcm is
  'Reservoir capacity in million cubic metres.';
comment on column public.dams.wikipedia is
  'URL of the English Wikipedia article.';

create trigger dams_set_updated_at
  before update on public.dams
  for each row execute function public.set_updated_at();

-- Access ---------------------------------------------------------------------------

alter table public.dams enable row level security;

create policy dams_select
  on public.dams
  for select
  to anon, authenticated
  using (true);

revoke all on table public.dams from public, anon, authenticated;
grant select on table public.dams to anon, authenticated;
grant select, insert, update, delete on table public.dams to service_role;
