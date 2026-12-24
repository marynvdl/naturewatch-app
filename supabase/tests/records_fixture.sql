-- Fixture for the records migrations. Rolls back, so places stays empty.
-- Run it after supabase db reset and before supabase/import_wdpa.py.

\set ON_ERROR_STOP on
begin;

do $$
begin
  if (select count(*) from public.places) <> 0 then
    raise exception 'expected places to be empty before the fixture';
  end if;
  if not exists (
    select 1
    from public.source_releases
    join public.sources on sources.id = source_releases.source_id
    where source_releases.source_id = 'wdpca'
      and source_releases.version_label = 'October 2026'
      and source_releases.released_on = date '2026-10-01'
      and source_releases.citation like 'UNEP-WCMC and IUCN (2026), Protected Planet: The World Database on Protected and Conserved Areas (WDPCA) [On-line], October 2026, %'
      and sources.source_kind = 'dataset'
      and sources.licence_id = 'wdpa-terms'
      and download_url = 'https://pp-import-production.s3.eu-west-1.amazonaws.com/WDPA_WDOECM_Oct2026_Public.zip'
      and checksum = 'f5f5e50f230923619ad60faf8296e4f39a4d8c1b14bb6ea80e82ea6db6292b1c'
  ) then
    raise exception 'WDPCA October 2026 release does not match the pin';
  end if;
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'places'
      and column_name in ('gis_area', 'reported_area_km2', 'value', 'unit')
  ) then
    raise exception 'places stores a column this step does not use';
  end if;
  if not exists (
    select 1
    from public.stat_methods
    where id = 'area-weighted-spheroid-v1'
      and summary like '%WGS84%'
      and summary like '%kept in both%'
  ) then
    raise exception 'area-weighted-spheroid-v1 summary is missing';
  end if;
end $$;

-- A place as the importer stores it: the place, its details, its parcel id, its
-- site id when the site is new, and its version 1 boundary.
create function pg_temp.fixture_place(
  p_pid text,
  p_site text,
  p_name text,
  p_iucn text,
  p_iso3 text,
  p_wkt text,
  p_status text default 'published'
)
returns uuid
language plpgsql
as $$
declare
  new_id uuid;
  release uuid;
begin
  select id into release
  from public.source_releases
  where source_id = 'wdpca' and version_label = 'October 2026';

  insert into public.places (name, place_type_id, publication_status)
  values (p_name, 'conservation_area', p_status)
  returning id into new_id;

  insert into public.conservation_area_details (
    place_id, designation, iucn_category, iso3, realm,
    source_id, source_release_id, source_record_id, source_url
  ) values (
    new_id, 'National Park', p_iucn, string_to_array(p_iso3, ';'), 'Terrestrial',
    'wdpca', release, p_site, 'https://www.protectedplanet.net/' || p_site
  );

  insert into public.place_source_ids (
    place_id, source_id, id_kind, source_record_id, match_status,
    first_seen_release_id, last_seen_release_id
  ) values (
    new_id, 'wdpca', 'wdpa_site_pid', p_pid, 'confirmed', release, release
  );

  insert into public.place_source_ids (
    place_id, source_id, id_kind, source_record_id, match_status,
    first_seen_release_id, last_seen_release_id
  ) values (
    new_id, 'wdpca', 'wdpa_site_id', p_site, 'confirmed', release, release
  )
  on conflict (source_id, id_kind, source_record_id) where match_status = 'confirmed'
  do nothing;

  insert into public.place_boundaries (
    place_id, version_number, geom, source_id, source_release_id, source_record_id,
    source_url, review_status, is_current
  ) values (
    new_id, 1,
    extensions.ST_GeomFromText(p_wkt, 4326)::extensions.geometry(MultiPolygon, 4326),
    'wdpca', release, p_pid, 'https://www.protectedplanet.net/' || p_site, 'approved', true
  );
  return new_id;
end;
$$;

-- The place a confirmed SITE_PID points at.
create function pg_temp.fixture_id(p_pid text)
returns uuid
language sql
stable
as $$
  select place_id
  from public.place_source_ids
  where source_id = 'wdpca'
    and id_kind = 'wdpa_site_pid'
    and match_status = 'confirmed'
    and source_record_id = p_pid;
$$;

select pg_temp.fixture_place(
  'fixture-pilot', 'fixture-pilot-site', 'Pilot Park', 'II', 'ZAF',
  'MULTIPOLYGON(((27 -26, 27.2 -26, 27.2 -25.8, 27 -25.8, 27 -26)))'
);
select pg_temp.fixture_place(
  'fixture-small', 'fixture-small-site', 'Small Park', 'IV', 'ZAF',
  'MULTIPOLYGON(((27.5 -26, 27.502 -26, 27.502 -25.998, 27.5 -25.998, 27.5 -26)))'
);
select pg_temp.fixture_place(
  'fixture-abroad', 'fixture-abroad-site', 'Chobe Fixture', 'II', 'BWA',
  'MULTIPOLYGON(((24 -21, 24.2 -21, 24.2 -20.8, 24 -20.8, 24 -21)))'
);

do $$
declare
  pilot_count int;
  release date;
  pilot_area double precision;
  pilot_expected double precision;
  small_area double precision;
  small_expected double precision;
  generated text;
  expression text;
begin
  select count(*) into pilot_count from public.listed_places;
  if pilot_count <> 2 then
    raise exception 'listed_places returned % rows, expected 2', pilot_count;
  end if;
  if not exists (
    select 1 from public.listed_places where site_pid = 'fixture-pilot' and iso3 = 'ZAF'
  ) then
    raise exception 'listed_places omitted the South Africa place';
  end if;
  if not exists (
    select 1 from public.listed_places where site_pid = 'fixture-abroad' and iso3 = 'BWA'
  ) then
    raise exception 'listed_places omitted the place outside South Africa';
  end if;

  select release_month, area_km2
    into release, pilot_area
  from public.listed_places
  where site_pid = 'fixture-pilot';

  if release <> date '2026-10-01'
    or extract(year from release)::int <> 2026
    or extract(month from release)::int <> 10 then
    raise exception 'release month is not October 2026: %', release;
  end if;
  if exists (
    select 1 from public.listed_places
    where source_name is distinct from 'World Database on Protected and Conserved Areas'
      or citation not like 'UNEP-WCMC and IUCN (2026), Protected Planet:%'
  ) then
    raise exception 'listed_places is not joined to the WDPCA source and its citation';
  end if;

  select
    area_km2,
    extensions.ST_Area(geom::extensions.geography, true) / 1e6
  into pilot_area, pilot_expected
  from public.place_boundaries
  where place_id = pg_temp.fixture_id('fixture-pilot') and is_current;

  if pilot_area is distinct from pilot_expected then
    raise exception 'pilot area_km2 % does not match the geography calculation %',
      pilot_area, pilot_expected;
  end if;
  if pilot_area < 10 then
    raise exception 'pilot area_km2 % is below 10', pilot_area;
  end if;

  select
    area_km2,
    extensions.ST_Area(geom::extensions.geography, true) / 1e6
  into small_area, small_expected
  from public.place_boundaries
  where place_id = pg_temp.fixture_id('fixture-small') and is_current;

  if small_area is distinct from small_expected then
    raise exception 'small area_km2 % does not match the geography calculation %',
      small_area, small_expected;
  end if;
  if small_area >= 10 then
    raise exception 'filter fixture area_km2 % should be under 10', small_area;
  end if;
  if exists (select 1 from public.listed_places where site_pid = 'fixture-small') then
    raise exception 'the place below 10 km2 was returned by listed_places';
  end if;

  select is_generated, generation_expression
    into generated, expression
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'place_boundaries'
    and column_name = 'area_km2';
  if generated is distinct from 'ALWAYS' then
    raise exception 'place_boundaries.area_km2 is not a stored generated column';
  end if;
  if expression is not null and (
    expression not ilike '%st_area%'
    or expression not ilike '%geography%'
    or expression ilike '%transform%'
    or expression ilike '%3857%'
  ) then
    raise exception 'area_km2 expression is %', expression;
  end if;

  if not exists (
    select 1
    from pg_class
    where oid = 'public.places'::regclass
      and relrowsecurity
  ) then
    raise exception 'row level security is not enabled on places';
  end if;

  if exists (
    select 1
    from pg_class
    where oid in (
      'public.sources'::regclass,
      'public.source_releases'::regclass,
      'public.licences'::regclass,
      'public.stat_methods'::regclass
    )
      and not relrowsecurity
  ) then
    raise exception 'row level security is not enabled on sources, source_releases, licences, or stat_methods';
  end if;

  if to_regclass('public.source_releases') is null
    or not exists (select 1 from public.sources where id = 'wdpca' and licence_id = 'wdpa-terms')
    or not exists (
      select 1 from public.licences
      where id = 'wdpa-terms'
        and requires_attribution
        and not share_alike
        and not allows_commercial
    ) then
    raise exception 'sources, source_releases, or licences does not hold the WDPCA rows';
  end if;

  begin
    insert into public.source_releases (
      id, source_id, version_label, released_on, download_url, checksum, citation
    ) values (
      gen_random_uuid(), 'no-such-source', 'v1', date '2026-01-01', 'x', 'x', 'x'
    );
    raise exception 'a release was stored for a missing source';
  exception
    when foreign_key_violation then
      null;
  end;

  if to_regclass('public.pilot_place_map') is not null
    or to_regprocedure('public.sync_pilot_place_map()') is not null then
    raise exception 'pilot_place_map or sync_pilot_place_map still exists';
  end if;

  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public'
      and table_name in (
        'sources', 'source_releases', 'licences', 'places', 'stat_methods',
        'place_categories', 'place_types', 'conservation_area_details', 'place_source_ids'
      )
      and column_name in ('created_at', 'updated_at')
      and data_type = 'timestamp with time zone'
      and is_nullable = 'NO'
      and column_default = 'now()'
  ) <> 18 then
    raise exception 'a table is missing created_at or updated_at with default now()';
  end if;

  if (
    select count(*)
    from pg_trigger
    where not tgisinternal
      and tgfoid = 'public.set_updated_at()'::regprocedure
      and tgrelid in (
        'public.sources'::regclass,
        'public.source_releases'::regclass,
        'public.licences'::regclass,
        'public.places'::regclass,
        'public.stat_methods'::regclass,
        'public.place_categories'::regclass,
        'public.place_types'::regclass,
        'public.conservation_area_details'::regclass,
        'public.place_source_ids'::regclass
      )
  ) <> 9 then
    raise exception 'set_updated_at() is not the update trigger on all nine tables';
  end if;

  if exists (
    select 1
    from public.places
    where id = pg_temp.fixture_id('fixture-pilot')
      and (created_at <> now() or updated_at <> now())
  ) then
    raise exception 'a new place did not get created_at and updated_at now()';
  end if;

  update public.places
  set
    created_at = timestamptz '2000-01-01 00:00:00+00',
    updated_at = timestamptz '2000-01-01 00:00:00+00'
  where id = pg_temp.fixture_id('fixture-pilot');
  update public.places
  set name = 'Pilot Park Renamed'
  where id = pg_temp.fixture_id('fixture-pilot');
  if not exists (
    select 1
    from public.places
    where id = pg_temp.fixture_id('fixture-pilot')
      and name = 'Pilot Park Renamed'
      and created_at = timestamptz '2000-01-01 00:00:00+00'
      and updated_at = now()
  ) then
    raise exception 'an update did not set updated_at, or it changed created_at';
  end if;
  update public.places
  set name = 'Pilot Park'
  where id = pg_temp.fixture_id('fixture-pilot');

  if has_function_privilege('anon', 'public.set_updated_at()', 'execute')
    or has_function_privilege('authenticated', 'public.set_updated_at()', 'execute') then
    raise exception 'anon or authenticated can execute set_updated_at';
  end if;

  if not has_column_privilege('anon', 'public.places', 'created_at', 'SELECT')
    or not has_column_privilege('anon', 'public.places', 'updated_at', 'SELECT')
    or not has_column_privilege('authenticated', 'public.places', 'updated_at', 'SELECT') then
    raise exception 'anon or authenticated cannot select places.created_at or updated_at';
  end if;

  if not has_column_privilege('anon', 'public.places', 'name', 'SELECT')
    or not has_column_privilege('authenticated', 'public.places', 'name', 'SELECT') then
    raise exception 'anon or authenticated cannot select place attributes';
  end if;
  if has_table_privilege('anon', 'public.places', 'INSERT')
    or has_table_privilege('authenticated', 'public.places', 'INSERT') then
    raise exception 'anon or authenticated can insert places';
  end if;
  if has_table_privilege('anon', 'public.sources', 'INSERT')
    or has_table_privilege('anon', 'public.source_releases', 'INSERT')
    or has_table_privilege('anon', 'public.licences', 'INSERT')
    or has_table_privilege('authenticated', 'public.source_releases', 'UPDATE')
    or has_table_privilege('authenticated', 'public.licences', 'UPDATE')
    or has_table_privilege('anon', 'public.stat_methods', 'INSERT')
    or has_table_privilege('authenticated', 'public.sources', 'INSERT')
    or has_table_privilege('authenticated', 'public.stat_methods', 'INSERT') then
    raise exception 'anon or authenticated can write sources, source_releases, licences, or stat_methods';
  end if;

  -- The pilot's 2024 cropland: three place_stats of one succeeded run, which the
  -- reads below use. A day old, so a later run in this transaction is newer.
  -- Task 07 backfilled the hosted ones from facts.
  with run as (
    insert into public.stat_runs (
      sprout_id, stat_method_id, selection, boundary_count, status, started_at, finished_at
    ) values (
      'cropland-2024-v1', 'area-weighted-spheroid-v1', '{}', 1, 'succeeded',
      now() - interval '1 day', now() - interval '1 day'
    ) returning id
  )
  insert into public.place_stats (
    stat_run_id, sprout_id, stat_method_id, place_id, boundary_id, stat_id,
    period_start, period_end, value, calculated_at
  )
  select run.id, 'cropland-2024-v1', 'area-weighted-spheroid-v1', boundary.place_id,
    boundary.id, stat.id, date '2024-01-01', date '2024-12-31', stat.value, now() - interval '1 day'
  from run
  cross join (
    values ('crops_area', 1.5::float8), ('crops_percent', 100.0 / 3.0), ('valid_coverage', 0.98)
  ) as stat (id, value)
  join public.place_boundaries as boundary
    on boundary.place_id = pg_temp.fixture_id('fixture-pilot') and boundary.is_current;
  -- As a load does: the list's cropland copy follows the new stats.
  perform public.refresh_place_crops_percent();

  -- Task 04: types, details, and source ids ----------------------------------

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'places'
      and column_name in (
        'place_type', 'source_release_id', 'source_id', 'site_id',
        'designation', 'iucn_category', 'iso3', 'realm'
      )
  ) or to_regtype('public.place_type') is not null then
    raise exception 'places still has the place_type enum or an old WDPCA column';
  end if;

  if exists (
    select 1
    from pg_class
    where oid in (
      'public.place_categories'::regclass,
      'public.place_types'::regclass,
      'public.conservation_area_details'::regclass,
      'public.place_source_ids'::regclass
    )
      and not relrowsecurity
  ) then
    raise exception 'row level security is not enabled on a task 04 table';
  end if;

  if (
      select count(*) from public.place_types
      where place_category_id not in ('recognition', 'ecology')
    ) <> 1
    or not exists (
      select 1 from public.place_types
      where id = 'conservation_area'
        and place_category_id = 'conservation_area'
        and details_kind = 'conservation_area'
    ) then
    raise exception 'place_types does not hold conservation_area beside the recognitions and ecoregion';
  end if;

  if exists (
    select 1 from public.places
    where place_type_id <> 'conservation_area' or publication_status <> 'published'
  ) then
    raise exception 'a fixture place is not a published conservation area';
  end if;

  if (
    select data_type from information_schema.columns
    where table_schema = 'public' and table_name = 'listed_places' and column_name = 'iso3'
  ) <> 'text' then
    raise exception 'listed_places.iso3 is not text';
  end if;

  update public.conservation_area_details
  set iso3 = array['BWA', 'ZWE']
  where place_id = pg_temp.fixture_id('fixture-abroad');
  if (
    select iso3 from public.listed_places where site_pid = 'fixture-abroad'
  ) is distinct from 'BWA;ZWE' then
    raise exception 'listed_places did not join a two-country iso3 with ;';
  end if;
  update public.conservation_area_details
  set iso3 = array['BWA']
  where place_id = pg_temp.fixture_id('fixture-abroad');

  if (
    select site_id from public.listed_places where site_pid = 'fixture-pilot'
  ) is distinct from 'fixture-pilot-site' then
    raise exception 'listed_places.site_id does not read the details source record';
  end if;

  begin
    insert into public.place_source_ids (
      place_id, source_id, id_kind, source_record_id, match_status
    ) values (
      pg_temp.fixture_id('fixture-abroad'), 'wdpca', 'wdpa_site_pid', 'fixture-pilot', 'confirmed'
    );
    raise exception 'a second confirmed row for one SITE_PID was stored';
  exception
    when unique_violation then
      null;
  end;

  insert into public.place_source_ids (
    place_id, source_id, id_kind, source_record_id, match_status
  ) values (
    pg_temp.fixture_id('fixture-abroad'), 'wdpca', 'wdpa_site_pid', 'fixture-pilot', 'proposed'
  );
  delete from public.place_source_ids
  where match_status = 'proposed' and source_record_id = 'fixture-pilot';

  begin
    update public.places
    set merged_into_place_id = pg_temp.fixture_id('fixture-abroad')
    where id = pg_temp.fixture_id('fixture-pilot');
    raise exception 'merged_into_place_id was set on a published place';
  exception
    when check_violation then
      null;
  end;

  begin
    update public.places
    set publication_status = 'merged', merged_into_place_id = id
    where id = pg_temp.fixture_id('fixture-pilot');
    raise exception 'a place was merged into itself';
  exception
    when check_violation then
      null;
  end;

  begin
    update public.places
    set publication_status = 'hidden'
    where id = pg_temp.fixture_id('fixture-pilot');
    raise exception 'an unknown publication status was stored';
  exception
    when check_violation then
      null;
  end;

  declare
    other_id uuid;
  begin
    insert into public.place_categories (id, title) values ('fixture_category', 'Fixture');
    insert into public.place_types (id, place_category_id, title)
    values ('fixture_type', 'fixture_category', 'Fixture type');
    insert into public.places (name, place_type_id, publication_status)
    values ('Not a conservation area', 'fixture_type', 'published')
    returning id into other_id;
    begin
      insert into public.conservation_area_details (place_id, iso3, source_id)
      values (other_id, array['ZAF'], 'wdpca');
      raise exception 'conservation area details were stored for another type';
    exception
      when check_violation then
        null;
    end;
    delete from public.places where id = other_id;
    delete from public.place_types where id = 'fixture_type';
    delete from public.place_categories where id = 'fixture_category';
  end;

  begin
    insert into public.conservation_area_details (place_id, iso3, source_id, source_release_id)
    values (pg_temp.fixture_id('fixture-pilot'), array['ZAF'], 'wdpca', gen_random_uuid());
    raise exception 'details were stored twice, or with a release of another source';
  exception
    when unique_violation or foreign_key_violation then
      null;
  end;

  perform pg_temp.fixture_place(
    'fixture-draft', 'fixture-draft-site', 'Draft Park', 'II', 'ZAF',
    'MULTIPOLYGON(((29 -26, 29.2 -26, 29.2 -25.8, 29 -25.8, 29 -26)))',
    'draft'
  );
  if exists (select 1 from public.place_summaries where site_pid = 'fixture-draft')
    or exists (
      select 1 from public.places_in_extent(array['conservation_area'], 28.5, -27, 29.5, -25)
    )
    or exists (select 1 from public.place_bounds(pg_temp.fixture_id('fixture-draft'))) then
    raise exception 'a draft place was returned by place_summaries, the extent, or place_bounds';
  end if;
  if not exists (select 1 from public.place_bounds(pg_temp.fixture_id('fixture-pilot'))) then
    raise exception 'place_bounds did not return the published pilot place';
  end if;

  if (
    select count(*) from public.place_stats_preferred
    where place_id = pg_temp.fixture_id('fixture-pilot')
  ) <> 3 then
    raise exception 'South Africa place lost its cropland stats';
  end if;
end $$;
do $$
declare
  role_name text;
  readable int;
  pilot_count int;
begin
  foreach role_name in array array['anon', 'authenticated']
  loop
    perform set_config('role', role_name, true);

    select count(*) into readable from (
      select id, place_type_id, publication_status, merged_into_place_id from public.places
    ) as attribute_rows;
    if readable <> 3 then
      raise exception '% saw % place rows, expected the 3 published ones', role_name, readable;
    end if;

    if (select count(*) from public.place_categories) <> 3
      or (select count(*) from public.place_types) <> 8
      or (select count(*) from public.conservation_area_details) <> 3
      or (select count(*) from public.place_source_ids) <> 6 then
      raise exception '% cannot read the task 04 tables, or read a draft place''s rows', role_name;
    end if;

    begin
      insert into public.place_types (id, place_category_id, title)
      values ('fixture_type', 'conservation_area', 'x');
      raise exception '% inserted a place type', role_name;
    exception
      when insufficient_privilege then
        null;
    end;
    begin
      update public.conservation_area_details set designation = 'x';
      raise exception '% updated conservation area details', role_name;
    exception
      when insufficient_privilege then
        null;
    end;
    begin
      delete from public.place_source_ids;
      raise exception '% deleted place source ids', role_name;
    exception
      when insufficient_privilege then
        null;
    end;

    if not exists (select 1 from public.sources where id = 'wdpca')
      or not exists (select 1 from public.source_releases where source_id = 'wdpca')
      or not exists (select 1 from public.licences where id = 'wdpa-terms') then
      raise exception '% cannot read sources, source_releases, and licences', role_name;
    end if;
    if exists (
      select 1 from public.listed_places where citation is null
    ) then
      raise exception '% read listed_places without a citation', role_name;
    end if;

    select count(*) into pilot_count
    from public.listed_places
    where release_month = date '2026-10-01';
    if pilot_count <> 2 then
      raise exception '% saw % October 2026 pilot rows, expected 2', role_name, pilot_count;
    end if;

    if (
      select distinct stat_method_id
      from public.place_stats
    ) <> 'area-weighted-spheroid-v1' then
      raise exception '% could not read the stats method', role_name;
    end if;
    if not exists (
      select 1 from public.stat_methods where id = 'area-weighted-spheroid-v1'
    ) or not exists (
      select 1 from public.stat_methods where id = 'area-weighted-ledger-v1'
    ) then
      raise exception '% could not read stat_methods', role_name;
    end if;

    begin
      insert into public.place_stats (
        stat_run_id, sprout_id, stat_method_id, place_id, boundary_id, stat_id,
        period_start, period_end, value, calculated_at
      )
      values (
        '00000000-0000-0000-0000-000000000000',
        'cropland-2024-v1',
        'area-weighted-spheroid-v1',
        '00000000-0000-0000-0000-000000000000',
        '00000000-0000-0000-0000-000000000000',
        'crops_percent',
        date '2024-01-01',
        date '2024-12-31',
        1,
        now()
      );
      raise exception '% inserted a place_stats row', role_name;
    exception
      when insufficient_privilege then
        null;
    end;
  end loop;
end $$;

do $$
declare
  window_count int;
  window_total bigint;
  extent_count int;
  stats_count bigint;
  kept uuid[];
  window_row record;
begin
  perform set_config('role', 'anon', true);

  select count(*), min(total_count)
    into window_count, window_total
  from public.place_window(
    array['conservation_area'], '', false, 'size-desc', null, null, 0, 100, null, null, null, null, 50
  );
  if window_count <> 2 or window_total <> 2 then
    raise exception 'place_window returned % of %, expected 2 of 2',
      window_count, window_total;
  end if;

  select * into window_row
  from public.place_window(
    array['conservation_area'], '', false, 'size-desc', null, null, 0, 100, null, null, null, null, 50
  ) as listed
  where listed.name = 'Pilot Park';
  if to_jsonb(window_row) ? 'geom' then
    raise exception 'place_window returned geom';
  end if;
  if window_row.cropland_percent is null then
    raise exception 'place_window did not join the South Africa cropland stat';
  end if;

  select * into window_row
  from public.place_window(
    array['conservation_area'], '', false, 'size-desc', null, null, 0, 100, null, null, null, null, 50
  ) as listed
  where listed.name = 'Chobe Fixture';
  if window_row.iso3 is distinct from 'BWA' then
    raise exception 'the list omitted the place outside South Africa';
  end if;
  if window_row.cropland_percent is not null then
    raise exception 'the place outside South Africa has a cropland stat';
  end if;

  select count(*) into extent_count
  from public.places_in_extent(array['conservation_area'], 26, -27, 28, -25);
  if extent_count <> 1 then
    raise exception 'extent that covers the park returned %', extent_count;
  end if;
  select count(*) into extent_count
  from public.places_in_extent(array['conservation_area'], 23.5, -21.5, 24.5, -20.5);
  if extent_count <> 1 then
    raise exception 'extent that covers the place outside South Africa returned %', extent_count;
  end if;
  select count(*) into extent_count
  from public.places_in_extent(array['conservation_area'], 0, -10, 1, -9);
  if extent_count <> 0 then
    raise exception 'extent that misses the park returned %', extent_count;
  end if;

  if public.place_window_count(
    array['conservation_area'], 'Pilot', false, null, null, 0, 100, null, null, null, null
  ) <> 1 then
    raise exception 'name search did not match Pilot Park';
  end if;
  if public.place_window_count(
    array['conservation_area'], 'zzz', false, null, null, 0, 100, null, null, null, null
  ) <> 0 then
    raise exception 'missing name search was not empty';
  end if;

  select place_count into stats_count from public.place_filter_stats(array['conservation_area']);
  if stats_count <> 2 then
    raise exception 'filter stats counted % places, expected 2', stats_count;
  end if;
  if (
    select array_length(size_bins, 1)
    from public.place_filter_stats(array['conservation_area'])
  ) <> 40 then
    raise exception 'filter stats did not return histogram bins';
  end if;

  kept := public.place_kept_ids(array['conservation_area'], null, null, 0, 100);
  if array_length(kept, 1) <> 2 then
    raise exception 'kept ids returned %', kept;
  end if;

  perform set_config('role', 'postgres', true);

  perform pg_temp.fixture_place(
    'fixture-cap-' || extra.n,
    'fixture-cap-site-' || extra.n,
    'Cap Park ' || extra.n,
    'II',
    'ZAF',
    'MULTIPOLYGON((('
      || (27 + extra.n)::text || ' -24, '
      || (27.2 + extra.n)::text || ' -24, '
      || (27.2 + extra.n)::text || ' -23.8, '
      || (27 + extra.n)::text || ' -23.8, '
      || (27 + extra.n)::text || ' -24)))'
  )
  from generate_series(1, 51) as extra(n);

  perform set_config('role', 'anon', true);
  select count(*), min(total_count)
    into window_count, window_total
  from public.place_window(
    array['conservation_area'], '', false, 'size-desc', null, null, 0, 100, null, null, null, null, 50
  );
  if window_count <> 50 or window_total <> 53 then
    raise exception 'capped window returned % of %, expected 50 of 53',
      window_count, window_total;
  end if;

  select count(*), min(total_count)
    into window_count, window_total
  from public.place_window(
    array['conservation_area'], '', false, 'size-desc', null, null, 0, 100, null, null, null, null, 50, 50
  );
  if window_count <> 3 or window_total <> 53 then
    raise exception 'offset window returned % of %, expected 3 of 53',
      window_count, window_total;
  end if;
end $$;

-- Task 05: boundaries ---------------------------------------------------------

do $$
declare
  pilot uuid := pg_temp.fixture_id('fixture-pilot');
  north_id uuid;
  south_id uuid;
  bounds record;
begin
  perform set_config('role', 'postgres', true);

  if not exists (
    select 1 from pg_class where oid = 'public.place_boundaries'::regclass and relrowsecurity
  ) then
    raise exception 'row level security is not enabled on place_boundaries';
  end if;
  if has_column_privilege('anon', 'public.place_boundaries', 'geom', 'SELECT')
    or has_column_privilege('authenticated', 'public.place_boundaries', 'geom', 'SELECT') then
    raise exception 'anon or authenticated can select place_boundaries.geom';
  end if;
  if has_table_privilege('anon', 'public.place_boundaries', 'INSERT')
    or has_table_privilege('authenticated', 'public.place_boundaries', 'UPDATE') then
    raise exception 'anon or authenticated can write place_boundaries';
  end if;
  if to_regclass('public.place_boundaries_geom_idx') is null then
    raise exception 'place_boundaries_geom_idx is missing';
  end if;

  if exists (
    select 1
    from public.places
    where not exists (
      select 1 from public.place_boundaries as b
      where b.place_id = places.id and b.is_current and b.version_number = 1
        and b.review_status = 'approved' and b.source_id = 'wdpca'
        and b.area_km2 = extensions.st_area(b.geom::extensions.geography, true) / 1e6
        and b.bbox_west = extensions.st_xmin(b.geom)
        and b.bbox_north = extensions.st_ymax(b.geom)
    )
  ) then
    raise exception 'a fixture place has no version 1 boundary with its area and box';
  end if;
  if (
    select count(*) from public.place_boundaries
  ) <> (select count(*) from public.places) then
    raise exception 'a place has a second boundary';
  end if;

  begin
    insert into public.place_boundaries (
      place_id, version_number, geom, source_id, review_status, is_current
    )
    select place_id, 2, geom, source_id, 'approved', true
    from public.place_boundaries where place_id = pilot;
    raise exception 'a second current boundary was stored';
  exception
    when unique_violation then
      null;
  end;
  begin
    insert into public.place_boundaries (
      place_id, version_number, geom, source_id, review_status, is_current
    )
    select place_id, 2, geom, source_id, 'proposed', true
    from public.place_boundaries where place_id = pilot;
    raise exception 'a current boundary that is not approved was stored';
  exception
    when check_violation then
      null;
  end;
  begin
    insert into public.place_boundaries (
      place_id, version_number, geom, source_id, review_status
    ) values (
      pilot, 2,
      extensions.ST_GeomFromText(
        'MULTIPOLYGON(((27 -26, 27.2 -25.8, 27.2 -26, 27 -25.8, 27 -26)))', 4326
      )::extensions.geometry(MultiPolygon, 4326),
      'wdpca', 'approved'
    );
    raise exception 'an approved invalid boundary was stored';
  exception
    when check_violation then
      null;
  end;
  insert into public.place_boundaries (
    place_id, version_number, geom, source_id, review_status
  ) values (
    pilot, 2,
    extensions.ST_GeomFromText(
      'MULTIPOLYGON(((27 -26, 27.2 -25.8, 27.2 -26, 27 -25.8, 27 -26)))', 4326
    )::extensions.geometry(MultiPolygon, 4326),
    'wdpca', 'proposed'
  );

  -- A site of two parcels that overlap, each its own place with its own boundary.
  -- The larger one is created first, so the site's wdpa_site_id row points at it.
  -- The row stays proposed until a person decides (task 06).
  north_id := pg_temp.fixture_place(
    'fixture-twin-north', 'fixture-twin-site', 'Twin Park North', 'II', 'ZAF',
    'MULTIPOLYGON(((30 -26, 30.3 -26, 30.3 -25.7, 30 -25.7, 30 -26)))'
  );
  south_id := pg_temp.fixture_place(
    'fixture-twin-south', 'fixture-twin-site', 'Twin Park South', 'IV', 'ZAF',
    'MULTIPOLYGON(((30.1 -26.2, 30.3 -26.2, 30.3 -25.9, 30.1 -25.9, 30.1 -26.2)))'
  );
  update public.conservation_area_details
  set designation = 'Buffer Zone'
  where place_id = south_id;
  update public.place_source_ids
  set match_status = 'proposed'
  where id_kind = 'wdpa_site_id' and source_record_id = 'fixture-twin-site';

  select * into bounds from public.place_bounds(north_id);
  if bounds.west <> 30 or bounds.south <> -26 or bounds.east <> 30.3 or bounds.north <> -25.7 then
    raise exception 'place_bounds did not return the parcel box: %', bounds;
  end if;
  if not exists (
    select 1 from public.places_in_extent(array['conservation_area'], 30.15, -26.15, 30.25, -26.1)
    where id = south_id
  ) then
    raise exception 'the extent does not match the parcel box';
  end if;

  perform set_config('role', 'anon', true);
  begin
    execute 'select geom from public.place_boundaries';
    raise exception 'anon read place_boundaries.geom';
  exception
    when insufficient_privilege then
      null;
  end;
  if exists (
    select 1 from public.place_boundaries
    where not is_current
      or place_id = pg_temp.fixture_id('fixture-draft')
  ) then
    raise exception 'anon read a boundary that is not current, or a draft place''s';
  end if;
  if not exists (select 1 from public.place_boundaries where place_id = north_id and area_km2 > 0) then
    raise exception 'anon cannot read the current boundary''s area';
  end if;
  perform set_config('role', 'postgres', true);
end $$;

-- Task 05b: generic reads -------------------------------------------------------

do $$
declare
  south_id uuid;
begin
  -- place_summaries has every published place, also those the list leaves out.
  if not exists (
    select 1 from public.place_summaries
    where site_pid = 'fixture-small' and area_km2 < 10
  ) or exists (select 1 from public.listed_places where site_pid = 'fixture-small') then
    raise exception 'place_summaries should hold the small place, and listed_places should not';
  end if;
  if exists (select 1 from public.place_summaries where site_pid = 'fixture-draft') then
    raise exception 'place_summaries returned a draft place';
  end if;
  if exists (select 1 from public.place_window(array['ecoregion'])) then
    raise exception 'place_window returned a place of another type';
  end if;
  if (select place_count from public.place_filter_stats(array['ecoregion'])) <> 0 then
    raise exception 'place_filter_stats counted a place of another type';
  end if;

  -- A merged place has no summary and no bounds.
  select id into south_id from public.places where name = 'Twin Park South';
  update public.places
  set publication_status = 'merged',
    merged_into_place_id = pg_temp.fixture_id('fixture-twin-north')
  where id = south_id;
  if exists (select 1 from public.place_summaries where id = south_id)
    or exists (select 1 from public.place_bounds(south_id)) then
    raise exception 'place_summaries or place_bounds returned a merged place';
  end if;
  update public.places
  set publication_status = 'published', merged_into_place_id = null
  where id = south_id;

  -- anon reads the generic functions and views, and never geometry.
  perform set_config('role', 'anon', true);
  if (select max(total_count) from public.place_window(array['conservation_area']))
    <> (select count(*) from public.listed_places where place_type_id = 'conservation_area') then
    raise exception 'anon cannot read place_window';
  end if;
  perform public.place_filter_stats(array['conservation_area']);
  perform public.place_rank(array['conservation_area'], south_id);
  perform public.place_window_count(array['conservation_area']);
  perform public.place_kept_ids(array['conservation_area']);
  perform 1 from public.place_summaries;
  perform 1 from public.place_crops_percent;
  perform set_config('role', 'postgres', true);
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name in ('place_summaries', 'listed_places', 'place_crops_percent')
      and udt_name = 'geometry'
  ) then
    raise exception 'a generic read view returns geometry';
  end if;
end $$;

-- Task 06: keep a site's parcels apart, or merge them ------------------------------

select pg_temp.fixture_place(
  'fixture-zone-core', 'fixture-zone-site', 'Zoned Park Core', 'Ia', 'MEX',
  'MULTIPOLYGON(((-100 20, -99.9 20, -99.9 20.1, -100 20.1, -100 20)))'
);
select pg_temp.fixture_place(
  'fixture-zone-buffer', 'fixture-zone-site', 'Zoned Park', 'VI', 'MEX',
  'MULTIPOLYGON(((-99.9 20, -99.7 20, -99.7 20.2, -99.9 20.2, -99.9 20)))'
);

do $$
declare
  north_id uuid := pg_temp.fixture_id('fixture-twin-north');
  south_id uuid;
  core_id uuid := pg_temp.fixture_id('fixture-zone-core');
  buffer_id uuid := pg_temp.fixture_id('fixture-zone-buffer');
  union_geom extensions.geometry;
begin
  select id into south_id from public.places where name = 'Twin Park South';

  if has_function_privilege('anon', 'public.merge_wdpa_site(text, text)', 'execute')
    or has_function_privilege('authenticated', 'public.merge_wdpa_site(text, text)', 'execute')
    or has_function_privilege('anon', 'public.keep_wdpa_site_apart(text)', 'execute')
    or has_function_privilege('authenticated', 'public.keep_wdpa_site_apart(text)', 'execute') then
    raise exception 'anon or authenticated can decide a site';
  end if;
  if not has_function_privilege('anon', 'public.place_merged_into(uuid)', 'execute') then
    raise exception 'anon cannot ask where a place was merged';
  end if;

  -- The zoned site's row is on its larger parcel and proposed, as task 05a left them.
  update public.place_source_ids
  set place_id = buffer_id, match_status = 'proposed'
  where id_kind = 'wdpa_site_id' and source_record_id = 'fixture-zone-site';

  -- Refusals: one parcel, and a row that is not proposed.
  begin
    perform public.keep_wdpa_site_apart('fixture-pilot-site');
    raise exception 'a single-parcel site was kept apart';
  exception when check_violation then null;
  end;
  begin
    perform public.merge_wdpa_site('fixture-pilot-site');
    raise exception 'a single-parcel site was merged';
  exception when check_violation then null;
  end;
  update public.place_source_ids set match_status = 'retired'
  where id_kind = 'wdpa_site_id' and source_record_id = 'fixture-zone-site';
  begin
    perform public.merge_wdpa_site('fixture-zone-site');
    raise exception 'a site with a retired row was merged';
  exception when check_violation then null;
  end;
  begin
    perform public.keep_wdpa_site_apart('fixture-zone-site');
    raise exception 'a site with a retired row was kept apart';
  exception when check_violation then null;
  end;
  update public.place_source_ids set match_status = 'proposed'
  where id_kind = 'wdpa_site_id' and source_record_id = 'fixture-zone-site';

  -- Keep apart.
  perform public.keep_wdpa_site_apart('fixture-zone-site');
  if (
    select match_status from public.place_source_ids
    where id_kind = 'wdpa_site_id' and source_record_id = 'fixture-zone-site'
      and place_id = buffer_id
  ) is distinct from 'confirmed' then
    raise exception 'keeping apart did not confirm the site row on its place';
  end if;
  if (select count(*) from public.listed_places where id in (core_id, buffer_id)) <> 2 then
    raise exception 'a kept-apart parcel is not listed';
  end if;
  begin
    perform public.keep_wdpa_site_apart('fixture-zone-site');
    raise exception 'a confirmed site was kept apart twice';
  exception when check_violation then null;
  end;

  -- Merge.
  select extensions.st_union(geom) into union_geom
  from public.place_boundaries
  where place_id in (north_id, south_id) and is_current;
  if public.merge_wdpa_site('fixture-twin-site', 'Twin Park') <> 1 then
    raise exception 'the merge did not merge exactly one place';
  end if;
  if (select name from public.places where id = north_id) is distinct from 'Twin Park' then
    raise exception 'the kept place was not renamed';
  end if;
  if not exists (
    select 1 from public.place_boundaries
    where place_id = north_id and is_current and review_status = 'approved'
      and source_record_id = 'fixture-twin-site'
      and version_number = 2
      and extensions.st_equals(geom, union_geom)
  ) then
    raise exception 'the kept place''s current boundary is not the union';
  end if;
  if exists (select 1 from public.place_boundaries where place_id = south_id and is_current)
    or not exists (
      select 1 from public.place_boundaries
      where place_id = south_id and not is_current and superseded_at is not null
        and source_record_id = 'fixture-twin-south'
    ) then
    raise exception 'the merged parcel kept a current boundary, or lost its own';
  end if;
  if (select publication_status from public.places where id = south_id) is distinct from 'merged'
    or (select merged_into_place_id from public.places where id = south_id) is distinct from north_id then
    raise exception 'the parcel was not merged into the kept place';
  end if;
  if pg_temp.fixture_id('fixture-twin-south') is distinct from north_id then
    raise exception 'the merged SITE_PID does not point at the kept place';
  end if;
  if (
    select match_status from public.place_source_ids
    where id_kind = 'wdpa_site_id' and source_record_id = 'fixture-twin-site'
  ) is distinct from 'confirmed' then
    raise exception 'the merged site row is not confirmed';
  end if;
  if exists (
    select 1 from public.places
    where publication_status = 'published'
      and (select count(*) from public.place_boundaries as b
           where b.place_id = places.id and b.is_current) <> 1
  ) then
    raise exception 'a published place does not have exactly one current boundary';
  end if;

  if exists (select 1 from public.listed_places where id = south_id)
    or exists (select 1 from public.place_bounds(south_id))
    or abs(
      (select area_km2 from public.listed_places where id = north_id)
      - extensions.st_area(union_geom::extensions.geography, true) / 1e6
    ) > 1e-6 then
    raise exception 'the reads still list the merged parcel, or not the union';
  end if;

  perform set_config('role', 'anon', true);
  if public.place_merged_into(south_id) is distinct from north_id
    or public.place_merged_into(north_id) is not null
    or public.place_merged_into(gen_random_uuid()) is not null then
    raise exception 'place_merged_into does not resolve a merged place, and only that';
  end if;
  perform set_config('role', 'postgres', true);
end $$;

-- Task 07: stats --------------------------------------------------------------------

do $$
declare
  pilot uuid := pg_temp.fixture_id('fixture-pilot');
  other uuid;
  run_id uuid;
  later_run uuid;
  old_run uuid;
  current_boundary uuid;
  shown double precision;
  first_percent double precision;
  role_name text;
begin
  if exists (
    select 1 from pg_class
    where oid in (
      'public.stats'::regclass, 'public.sprouts'::regclass, 'public.stat_runs'::regclass,
      'public.place_stats'::regclass, 'public.stat_selections'::regclass
    )
      and not relrowsecurity
  ) then
    raise exception 'row level security is not enabled on a stats table';
  end if;
  if to_regclass('public.fact_methods') is not null
    or to_regclass('public.stat_run_issues') is null then
    raise exception 'fact_methods still exists, or stat_run_issues is missing';
  end if;
  if has_table_privilege('service_role', 'public.place_stats', 'UPDATE')
    or has_table_privilege('service_role', 'public.place_stats', 'DELETE')
    or not has_table_privilege('service_role', 'public.place_stats', 'INSERT') then
    raise exception 'service_role can change place_stats, or cannot add to it';
  end if;

  if (select count(*) from public.stats) <> 3 + 44 + 14  -- the backfill, task 05 and task 07 (dominant pressure)
    or (select count(*) from public.stat_selections
        where sprout_id = 'cropland-2024-v1' and period_start = date '2024-01-01') <> 3
    or (select array_agg(source_id) from public.sprout_sources where sprout_id = 'cropland-2024-v1')
       <> array['glad-annual-cropland'] then
    raise exception 'the stats, the selections, or the sprout source are not as the backfill wrote them';
  end if;

  select id into current_boundary
  from public.place_boundaries where place_id = pilot and is_current;
  select stat_run_id into run_id
  from public.place_stats where place_id = pilot limit 1;
  select value into first_percent
  from public.place_stats where stat_run_id = run_id and stat_id = 'crops_percent';

  if (select count(*) from public.place_stats where place_id = pilot) <> 3
    or exists (
      select 1 from public.place_stats where place_id = pilot and boundary_id <> current_boundary
    )
    or (select status from public.stat_runs where id = run_id) <> 'succeeded'
    or (select boundary_count from public.stat_runs where id = run_id) <> 1 then
    raise exception 'the pilot is not three place_stats of one succeeded run on its current boundary';
  end if;

  perform public.refresh_place_crops_percent();
  if (select percent from public.place_crops_percent where place_id = pilot)
     is distinct from 100.0 / 3.0::float8 then
    raise exception 'place_crops_percent does not return the stored percent';
  end if;

  -- A boundary of another place is refused.
  select id into other from public.places
  where id <> pilot and publication_status = 'published' limit 1;
  begin
    insert into public.place_stats (
      stat_run_id, sprout_id, stat_method_id, place_id, boundary_id, stat_id,
      period_start, period_end, value, calculated_at
    )
    select run_id, 'cropland-2024-v1', 'area-weighted-spheroid-v1', other, current_boundary,
      'crops_area', date '2024-01-01', date '2024-12-31', 1, now();
    raise exception 'a place_stats row was stored on another place''s boundary';
  exception
    when raise_exception then
      if sqlerrm not like 'boundary % is not a boundary of place %' then
        raise;
      end if;
  end;

  -- A run cannot be retracted without a reason, or finish while running.
  begin
    update public.stat_runs set status = 'retracted' where id = run_id;
    raise exception 'a run was retracted without a reason';
  exception
    when check_violation then
      null;
  end;

  -- A later run of the selected sprout and method replaces the value.
  insert into public.stat_runs (
    sprout_id, stat_method_id, selection, boundary_count, status, started_at, finished_at
  ) values (
    'cropland-2024-v1', 'area-weighted-spheroid-v1', '{}', 1, 'partial', now(), now()
  ) returning id into later_run;
  insert into public.place_stats (
    stat_run_id, sprout_id, stat_method_id, place_id, boundary_id, stat_id,
    period_start, period_end, value, calculated_at
  ) values (
    later_run, 'cropland-2024-v1', 'area-weighted-spheroid-v1', pilot, current_boundary,
    'crops_percent', date '2024-01-01', date '2024-12-31', 42, now()
  );
  perform public.refresh_place_crops_percent();
  if (select percent from public.place_crops_percent where place_id = pilot) <> 42 then
    raise exception 'the latest calculated_at of a partial run was not preferred';
  end if;

  -- A failed run is left out, and so is a retracted one.
  update public.stat_runs set status = 'failed' where id = later_run;
  perform public.refresh_place_crops_percent();
  if (select percent from public.place_crops_percent where place_id = pilot)
     is distinct from first_percent then
    raise exception 'a failed run was preferred';
  end if;
  update public.stat_runs
  set status = 'retracted', retracted_reason = 'fixture'
  where id = later_run;
  perform public.refresh_place_crops_percent();
  if (select percent from public.place_crops_percent where place_id = pilot)
     is distinct from first_percent then
    raise exception 'a retracted run was preferred';
  end if;

  -- A sprout that is not selected is left out.
  insert into public.sprouts (id, title, period_start, period_end, stac_href)
  values ('cropland-2024-v9', 'fixture', date '2024-01-01', date '2024-12-31', 'x');
  insert into public.stat_runs (
    sprout_id, stat_method_id, selection, boundary_count, status, started_at, finished_at
  ) values (
    'cropland-2024-v9', 'area-weighted-spheroid-v1', '{}', 1, 'succeeded', now(), now()
  ) returning id into old_run;
  insert into public.place_stats (
    stat_run_id, sprout_id, stat_method_id, place_id, boundary_id, stat_id,
    period_start, period_end, value, calculated_at
  ) values (
    old_run, 'cropland-2024-v9', 'area-weighted-spheroid-v1', pilot, current_boundary,
    'crops_percent', date '2024-01-01', date '2024-12-31', 7, now() + interval '1 day'
  );
  perform public.refresh_place_crops_percent();
  if (select count(*) from public.place_stats_preferred
      where place_id = pilot and stat_id = 'crops_percent') <> 1
    or (select percent from public.place_crops_percent where place_id = pilot)
       is distinct from first_percent then
    raise exception 'an unselected sprout was preferred';
  end if;

  -- After a new current boundary the place shows no value. The old rows stay.
  update public.place_boundaries
  set is_current = false, superseded_at = now()
  where id = current_boundary;
  insert into public.place_boundaries (
    place_id, version_number, geom, source_id, review_status, is_current
  )
  select place_id,
    (select max(version_number) + 1 from public.place_boundaries where place_id = pilot),
    geom, source_id, 'approved', true
  from public.place_boundaries where id = current_boundary;
  if exists (select 1 from public.place_stats_preferred where place_id = pilot)
    or (select count(*) from public.place_stats where place_id = pilot) <> 5 then
    raise exception 'a value on a superseded boundary was preferred, or a row was lost';
  end if;

  -- Visitors read the definitions and the values, and write nothing.
  foreach role_name in array array['anon', 'authenticated'] loop
    perform set_config('role', role_name, true);
    if (select count(*) from public.stats) <> 3 + 44 + 14  -- the backfill, task 05 and task 07 (dominant pressure)
      or (select count(*) from public.stat_selections) <> 3
      or not exists (select 1 from public.sprouts)
      or not exists (select 1 from public.stat_runs)
      or not exists (select 1 from public.place_stats)
      or not exists (select 1 from public.stat_methods) then
      raise exception '% cannot read the stats tables', role_name;
    end if;
    perform 1 from public.place_stats_preferred;
    begin
      insert into public.stats (id, title, unit, description) values ('x', 'x', 'count', 'x');
      raise exception '% inserted a stat', role_name;
    exception
      when insufficient_privilege then
        null;
    end;
    begin
      update public.stat_selections set sprout_id = 'cropland-2024-v9';
      raise exception '% changed a selection', role_name;
    exception
      when insufficient_privilege then
        null;
    end;
    perform set_config('role', 'postgres', true);
  end loop;

  perform set_config('role', 'service_role', true);
  begin
    update public.place_stats set value = 0 where place_id = pilot;
    raise exception 'service_role updated a place_stats row';
  exception
    when insufficient_privilege then
      null;
  end;
  perform set_config('role', 'postgres', true);
end $$;

-- Stats Ledger task 05: the ledger's registrations, derived percent, issues ----------

do $$
declare
  pilot uuid := pg_temp.fixture_id('fixture-pilot');
  current_boundary uuid;
  ledger_run uuid;
  role_name text;
begin
  if exists (
    select 1 from public.sprouts as s
    where s.id <> 'cropland-2024-v9'
      and not exists (select 1 from public.sprout_sources as ss where ss.sprout_id = s.id)
  ) or (select count(*) from public.sprouts
        where id <> 'cropland-2024-v9' and id not like 'pressure-%') <> 22
    or (select count(*) from public.sprout_sources where sprout_id = 'mines-2026-10-v1') <> 3 then
    raise exception 'a sprout has no source, or the ledger sprouts are not all registered';
  end if;

  select id into current_boundary
  from public.place_boundaries where place_id = pilot and is_current;

  insert into public.stat_runs (
    sprout_id, stat_method_id, selection, boundary_count, status, started_at, finished_at
  ) values (
    'cropland-2024-v2', 'area-weighted-ledger-v1', '{}', 1, 'succeeded', now(), now()
  ) returning id into ledger_run;
  insert into public.place_stats (
    stat_run_id, sprout_id, stat_method_id, place_id, boundary_id, stat_id,
    period_start, period_end, value, calculated_at
  ) values
    (ledger_run, 'cropland-2024-v2', 'area-weighted-ledger-v1', pilot, current_boundary,
     'crops_area', date '2024-01-01', date '2024-12-31', 5, now()),
    (ledger_run, 'cropland-2024-v2', 'area-weighted-ledger-v1', pilot, current_boundary,
     'crops_valid_area', date '2024-01-01', date '2024-12-31', 20, now());

  -- As the run's load does: the ledger for area and valid area, no stored percent.
  delete from public.stat_selections
  where period_start = date '2024-01-01' and stat_id in ('crops_percent', 'valid_coverage');
  update public.stat_selections
  set sprout_id = 'cropland-2024-v2', stat_method_id = 'area-weighted-ledger-v1'
  where stat_id = 'crops_area' and period_start = date '2024-01-01';
  insert into public.stat_selections (stat_id, period_start, sprout_id, stat_method_id)
  values ('crops_valid_area', date '2024-01-01', 'cropland-2024-v2', 'area-weighted-ledger-v1');

  perform public.refresh_place_crops_percent();
  if (select percent from public.place_crops_percent where place_id = pilot) <> 25
    or (select count(*) from public.place_stats_preferred
        where place_id = pilot and stat_id = 'crops_percent') <> 1
    or (select sprout_id from public.place_stats_preferred
        where place_id = pilot and stat_id = 'crops_percent') <> 'cropland-2024-v2' then
    raise exception 'crops_percent is not derived once from crops_area and crops_valid_area';
  end if;

  -- The list's copy changes at a refresh; the profile's read at once.
  delete from public.stat_selections
  where stat_id = 'crops_valid_area' and period_start = date '2024-01-01';
  if exists (select 1 from public.place_stats_preferred where place_id = pilot and stat_id = 'crops_percent')
    or (select percent from public.place_crops_percent where place_id = pilot) <> 25 then
    raise exception 'place_crops_percent changed before a refresh, or the profile read did not change';
  end if;
  perform set_config('role', 'service_role', true);
  perform public.refresh_place_crops_percent();
  perform set_config('role', 'postgres', true);
  if exists (select 1 from public.place_crops_percent where place_id = pilot) then
    raise exception 'a refresh by service_role did not drop the unselected percent';
  end if;
  insert into public.stat_selections (stat_id, period_start, sprout_id, stat_method_id)
  values ('crops_valid_area', date '2024-01-01', 'cropland-2024-v2', 'area-weighted-ledger-v1');
  perform public.refresh_place_crops_percent();

  -- A valid area of 0 gives 0, as the stored percent did.
  insert into public.place_stats (
    stat_run_id, sprout_id, stat_method_id, place_id, boundary_id, stat_id,
    period_start, period_end, value, calculated_at
  ) values (
    ledger_run, 'cropland-2024-v2', 'area-weighted-ledger-v1', pilot, current_boundary,
    'crops_valid_area', date '2024-01-02', date '2024-12-31', 0, now()
  );
  if exists (
    select 1 from public.place_stats_preferred
    where place_id = pilot and stat_id = 'crops_percent' and value <> 25
  ) then
    raise exception 'an unselected period was derived';
  end if;

  -- Issues: service_role adds them, nobody changes them, visitors read them.
  perform set_config('role', 'service_role', true);
  insert into public.stat_run_issues (stat_run_id, boundary_id, outcome, reason)
  values (ledger_run, current_boundary, 'failed', 'fixture');
  begin
    update public.stat_run_issues set reason = 'x';
    raise exception 'service_role updated an issue';
  exception
    when insufficient_privilege then
      null;
  end;
  perform set_config('role', 'postgres', true);
  begin
    insert into public.stat_run_issues (stat_run_id, boundary_id, outcome, reason)
    values (ledger_run, current_boundary, 'broken', 'fixture');
    raise exception 'an issue with an unknown outcome was stored';
  exception
    when check_violation then
      null;
    when unique_violation then
      null;
  end;

  foreach role_name in array array['anon', 'authenticated'] loop
    perform set_config('role', role_name, true);
    if not exists (select 1 from public.stat_run_issues)
      or not exists (select 1 from public.sprout_sources)
      or (select percent from public.place_crops_percent where place_id = pilot) <> 25 then
      raise exception '% cannot read the issues, the sprout sources, or the derived percent', role_name;
    end if;
    begin
      insert into public.stat_run_issues (stat_run_id, boundary_id, outcome, reason)
      values (ledger_run, current_boundary, 'skipped', 'x');
      raise exception '% inserted an issue', role_name;
    exception
      when insufficient_privilege then
        null;
    end;
    begin
      perform public.refresh_place_crops_percent();
      raise exception '% refreshed place_crops_percent', role_name;
    exception
      when insufficient_privilege then
        null;
    end;
    perform set_config('role', 'postgres', true);
  end loop;
end $$;

-- Task 08: the old reads and the places geometry are gone ------------------------

do $$
begin
  if to_regclass('public.protected_areas') is not null
    or to_regclass('public.facts') is not null
    or exists (
      select 1 from pg_proc
      where pronamespace = 'public'::regnamespace
        and proname in (
          'protected_areas_in_extent', 'protected_area_matched', 'protected_area_window',
          'protected_area_window_count', 'protected_area_rank', 'protected_area_kept_ids',
          'protected_area_filter_stats', 'backfill_place_boundaries', 'merge_wdpa_site_parcels',
          'unmerge_wdpa_site_parcels', 'backfill_place_stats_from_facts', 'places_set_bbox'
        )
    ) then
    raise exception 'a wrapper, facts, or a one-off function still exists';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'places'
      and column_name in ('geom', 'area_km2', 'bbox_west', 'bbox_south', 'bbox_east', 'bbox_north')
  ) or to_regclass('public.places_geom_idx') is not null then
    raise exception 'places still has its geometry, area, box, or geometry index';
  end if;
end $$;

-- Task 09: recognitions and relationships -------------------------------------------
-- A park, a World Heritage Site over all of it, a Ramsar site over half of it, and a
-- draft World Heritage record that must not move. The park is 0.2 by 0.2 degrees.

select pg_temp.fixture_place(
  'fixture-rec-park', 'fixture-rec-park-site', 'Recognised Park', 'II', 'ZWE',
  'MULTIPOLYGON(((30 -20, 30.2 -20, 30.2 -19.8, 30 -19.8, 30 -20)))'
);
select pg_temp.fixture_place(
  'fixture-rec-whs', 'fixture-rec-whs-site', 'Fixture Falls', 'Not Applicable', 'ZWE;ZMB',
  'MULTIPOLYGON(((29.9 -20.1, 30.3 -20.1, 30.3 -19.7, 29.9 -19.7, 29.9 -20.1)))'
);
select pg_temp.fixture_place(
  'fixture-rec-ramsar', 'fixture-rec-ramsar-site', 'Fixture Wetland', 'Not Applicable', 'ZWE',
  'MULTIPOLYGON(((30.1 -20, 30.3 -20, 30.3 -19.8, 30.1 -19.8, 30.1 -20)))'
);
select pg_temp.fixture_place(
  'fixture-rec-draft', 'fixture-rec-draft-site', 'Draft Heritage', 'Not Applicable', 'ZWE',
  'MULTIPOLYGON(((31 -20, 31.2 -20, 31.2 -19.8, 31 -19.8, 31 -20)))',
  'draft'
);
update public.conservation_area_details
set designation = 'World Heritage Site (natural or mixed)', designation_type = 'international'
where place_id in (pg_temp.fixture_id('fixture-rec-whs'), pg_temp.fixture_id('fixture-rec-draft'));
update public.conservation_area_details
set designation = 'RAMSAR Sites'
where place_id = pg_temp.fixture_id('fixture-rec-ramsar');

do $$
declare
  park uuid := pg_temp.fixture_id('fixture-rec-park');
  whs uuid := pg_temp.fixture_id('fixture-rec-whs');
  ramsar uuid := pg_temp.fixture_id('fixture-rec-ramsar');
  draft uuid := pg_temp.fixture_id('fixture-rec-draft');
  moved jsonb;
  summary record;
  overlap record;
  whs_boundary uuid;
  park_boundary uuid;
  ramsar_boundary uuid;
begin
  if public.recognition_type_for_designation('National Park') is not null
    or public.recognition_type_for_designation('Natura 2000 SCI') <> 'natura_2000_site'
    or public.recognition_type_for_designation('Biosphere Reserve') <> 'other_recognition'
    or public.recognition_type_for_designation('UNESCO-MAB Biosphere Reserve') <> 'biosphere_reserve' then
    raise exception 'recognition_type_for_designation does not follow record 21';
  end if;

  select jsonb_object_agg(result.recognition_type, result.moved) into moved
  from public.move_recognition_places() as result;
  if moved is distinct from '{"ramsar_site": 1, "world_heritage_site": 1}'::jsonb then
    raise exception 'the move returned %, expected one World Heritage and one Ramsar place', moved;
  end if;
  if exists (select 1 from public.move_recognition_places()) then
    raise exception 'a second move moved places again';
  end if;

  if (select place_type_id from public.places where id = whs) <> 'world_heritage_site'
    or (select place_type_id from public.places where id = ramsar) <> 'ramsar_site'
    or (select place_type_id from public.places where id = park) <> 'conservation_area'
    or (select place_type_id from public.places where id = draft) <> 'conservation_area' then
    raise exception 'the move gave a place the wrong type';
  end if;
  if exists (select 1 from public.conservation_area_details where place_id in (whs, ramsar))
    or not exists (
      select 1 from public.recognition_details
      where place_id = whs
        and designation = 'World Heritage Site (natural or mixed)'
        and designation_type = 'international'
        and iso3 = '{ZWE,ZMB}'
        and realm = 'Terrestrial'
        and source_record_id = 'fixture-rec-whs-site'
    ) then
    raise exception 'the World Heritage details did not move whole';
  end if;
  if (select count(*) from public.place_boundaries where place_id = whs) <> 1
    or (select count(*) from public.place_source_ids where place_id = whs) <> 2 then
    raise exception 'the move changed a boundary or a source id';
  end if;

  select * into summary from public.place_summaries where id = whs;
  if summary.designation <> 'World Heritage Site (natural or mixed)'
    or summary.iso3 <> 'ZWE;ZMB'
    or summary.site_id <> 'fixture-rec-whs-site'
    or summary.realm <> 'Terrestrial'
    or summary.iucn_category is not null then
    raise exception 'place_summaries did not read the recognition details: %', summary;
  end if;
  select * into summary from public.place_summaries where id = park;
  if summary.designation <> 'National Park' or summary.iucn_category <> 'II' then
    raise exception 'place_summaries lost the conservation area details: %', summary;
  end if;

  begin
    insert into public.conservation_area_details (place_id, iso3, source_id)
    values (whs, '{ZWE}', 'wdpca');
    raise exception 'conservation area details were stored for a recognition';
  exception
    when check_violation then
      null;
  end;
  begin
    insert into public.recognition_details (place_id, iso3, source_id)
    values (park, '{ZWE}', 'wdpca');
    raise exception 'recognition details were stored for a conservation area';
  exception
    when check_violation then
      null;
  end;

  -- The World Heritage Site covers the whole park, and the park is a quarter of it.
  select * into overlap from public.place_overlaps(whs) where place_id = park;
  if overlap is null
    or abs(overlap.object_coverage - 1) > 0.001
    or abs(overlap.subject_coverage - 0.25) > 0.01
    or overlap.place_type_id <> 'conservation_area' then
    raise exception 'place_overlaps(whs) returned % for the park', overlap;
  end if;
  -- Half the park lies under the Ramsar site, which is the same size.
  select * into overlap from public.place_overlaps(ramsar) where place_id = park;
  if overlap is null or abs(overlap.object_coverage - 0.5) > 0.01 then
    raise exception 'place_overlaps(ramsar) returned % for the park', overlap;
  end if;
  if exists (select 1 from public.place_overlaps(park) where place_id = draft) then
    raise exception 'place_overlaps returned a draft place';
  end if;
  if exists (select 1 from public.place_overlaps(pg_temp.fixture_id('fixture-pilot'))) then
    raise exception 'place_overlaps returned a place that does not overlap';
  end if;

  -- A subject of 800 vertices is cut into several pieces. The summed area of the
  -- pieces equals the whole-shape intersection with a square over a quarter of it.
  declare
    round_place uuid;
    square_place uuid;
    round_geom extensions.geometry := extensions.st_multi(extensions.st_buffer(
      extensions.st_setsrid(extensions.st_makepoint(40, 10), 4326), 0.5, 'quad_segs=200'));
    square_geom extensions.geometry := extensions.st_multi(
      extensions.st_makeenvelope(40, 10, 41, 11, 4326));
    expected double precision;
  begin
    if (select count(*) from extensions.st_subdivide(round_geom, 256)) < 2 then
      raise exception 'the round fixture is not cut into pieces';
    end if;
    insert into public.places (name, place_type_id, publication_status)
    values ('Fixture Round', 'conservation_area', 'published') returning id into round_place;
    insert into public.places (name, place_type_id, publication_status)
    values ('Fixture Square', 'ramsar_site', 'published') returning id into square_place;
    insert into public.place_boundaries (
      place_id, version_number, geom, source_id, source_release_id, review_status, is_current
    )
    select p.id, 1, p.geom, 'wdpca', release.id, 'approved', true
    from (values (round_place, round_geom), (square_place, square_geom)) as p (id, geom)
    cross join (select id from public.source_releases where source_id = 'wdpca' limit 1) as release;

    expected := extensions.st_area(
      extensions.st_intersection(round_geom, square_geom)::extensions.geography, true) / 1e6;
    select * into overlap from public.place_overlaps(round_place) where place_id = square_place;
    if overlap is null or abs(overlap.intersection_km2 - expected) > expected * 1e-6
      or abs(overlap.subject_coverage - 0.25) > 0.01 then
      raise exception 'place_overlaps on pieces returned %, expected % km2', overlap, expected;
    end if;
    select * into overlap from public.place_overlaps(square_place) where place_id = round_place;
    if overlap is null or abs(overlap.intersection_km2 - expected) > expected * 1e-6 then
      raise exception 'place_overlaps from the square returned %, expected % km2', overlap, expected;
    end if;
    delete from public.place_boundaries where place_id in (round_place, square_place);
    delete from public.places where id in (round_place, square_place);
  end;

  select id into whs_boundary from public.place_boundaries where place_id = whs and is_current;
  select id into park_boundary from public.place_boundaries where place_id = park and is_current;
  select id into ramsar_boundary from public.place_boundaries where place_id = ramsar and is_current;

  insert into public.place_relationships (
    subject_place_id, relationship_type_id, object_place_id, origin, status,
    subject_boundary_id, object_boundary_id, subject_coverage, object_coverage
  ) values
    (whs, 'recognises', park, 'derived', 'confirmed', whs_boundary, park_boundary, 0.25, 1),
    (ramsar, 'recognises', park, 'derived', 'proposed', ramsar_boundary, park_boundary, 0.5, 0.5);

  begin
    insert into public.place_relationships (
      subject_place_id, relationship_type_id, object_place_id, origin, status
    ) values (park, 'recognises', park, 'manual', 'confirmed');
    raise exception 'a place was linked to itself';
  exception
    when check_violation then
      null;
  end;
  begin
    insert into public.place_relationships (
      subject_place_id, relationship_type_id, object_place_id, origin, status
    ) values (park, 'recognises', whs, 'manual', 'proposed');
    raise exception 'the reverse of an active recognises link was stored';
  exception
    when check_violation then
      null;
  end;
  begin
    insert into public.place_relationships (
      subject_place_id, relationship_type_id, object_place_id, origin, status
    ) values (whs, 'recognises', park, 'manual', 'proposed');
    raise exception 'a second active recognises link was stored';
  exception
    when unique_violation then
      null;
  end;
  begin
    insert into public.place_relationships (
      subject_place_id, relationship_type_id, object_place_id, origin, status, object_coverage
    ) values (whs, 'located_in', park, 'manual', 'proposed', 0.5);
    raise exception 'a manual link stored a coverage';
  exception
    when check_violation then
      null;
  end;
  begin
    insert into public.place_relationships (
      subject_place_id, relationship_type_id, object_place_id, origin, status
    ) values (whs, 'located_in', park, 'derived', 'proposed');
    raise exception 'a derived link was stored without its boundaries';
  exception
    when check_violation then
      null;
  end;
  begin
    insert into public.place_relationships (
      subject_place_id, relationship_type_id, object_place_id, origin, status
    ) values (greatest(whs, park), 'overlaps', least(whs, park), 'manual', 'proposed');
    raise exception 'an overlaps link was stored with the larger id as its subject';
  exception
    when check_violation then
      null;
  end;
end $$;

do $$
declare
  role_name text;
  visible int;
begin
  foreach role_name in array array['anon', 'authenticated'] loop
    perform set_config('role', role_name, true);
    select count(*) into visible from public.place_relationships;
    if visible <> 1 then
      raise exception '% saw % relationships, expected the 1 confirmed one', role_name, visible;
    end if;
    if not exists (
      select 1 from public.recognition_details
      where place_id = pg_temp.fixture_id('fixture-rec-whs')
    ) or (select count(*) from public.place_relationship_types) <> 4 then
      raise exception '% cannot read recognition details or relationship types', role_name;
    end if;
    if exists (
      select 1 from public.place_window(
        array['conservation_area'], 'Fixture Falls', false, 'size-desc',
        null, null, 0, 100, null, null, null, null, 50
      )
    ) or not exists (
      select 1 from public.place_window(
        array['world_heritage_site'], '', false, 'size-desc',
        null, null, 0, 100, null, null, null, null, 50
      )
    ) then
      raise exception '% saw a recognition in the conservation area list, or not in its own', role_name;
    end if;
    begin
      perform 1 from public.place_overlaps(pg_temp.fixture_id('fixture-rec-whs'));
      raise exception '% ran place_overlaps', role_name;
    exception
      when insufficient_privilege then
        null;
    end;
    begin
      perform 1 from public.move_recognition_places();
      raise exception '% ran move_recognition_places', role_name;
    exception
      when insufficient_privilege then
        null;
    end;
    begin
      insert into public.place_relationships (
        subject_place_id, relationship_type_id, object_place_id, origin, status
      ) values (
        pg_temp.fixture_id('fixture-rec-ramsar'), 'located_in',
        pg_temp.fixture_id('fixture-rec-park'), 'manual', 'proposed'
      );
      raise exception '% inserted a relationship', role_name;
    exception
      when insufficient_privilege then
        null;
    end;
    perform set_config('role', 'postgres', true);
  end loop;
end $$;

-- Ecoregions task 01: an ecoregion place -------------------------------------------------
-- One ecoregion as import_ecoregions.py writes it, over the recognition fixture's park.

do $$
declare
  release uuid;
  eco uuid;
  park uuid := pg_temp.fixture_id('fixture-rec-park');
  summary record;
begin
  select id into release
  from public.source_releases
  where source_id = 'resolve-ecoregions' and version_label = '2017';
  if release is null
    or not exists (
      select 1 from public.sources
      where id = 'resolve-ecoregions' and licence_id = 'cc-by-4.0'
    )
    or not exists (
      select 1 from public.place_types
      where id = 'ecoregion' and place_category_id = 'ecology' and details_kind = 'ecoregion'
    ) then
    raise exception 'the ecology category, the ecoregion type, or the RESOLVE release is missing';
  end if;

  insert into public.places (name, place_type_id, publication_status)
  values ('Fixture savanna', 'ecoregion', 'published')
  returning id into eco;
  insert into public.place_boundaries (
    place_id, version_number, geom, source_id, source_release_id, source_record_id,
    review_status, is_current
  ) values (
    eco, 1,
    extensions.ST_GeomFromText(
      'MULTIPOLYGON(((29 -21, 31 -21, 31 -19, 29 -19, 29 -21)))', 4326
    )::extensions.geometry(MultiPolygon, 4326),
    'resolve-ecoregions', release, '9001', 'approved', true
  );
  insert into public.place_source_ids (
    place_id, source_id, id_kind, source_record_id, match_status,
    first_seen_release_id, last_seen_release_id
  ) values (eco, 'resolve-ecoregions', 'eco_id', '9001', 'confirmed', release, release);
  insert into public.ecoregion_details (
    place_id, biome, realm, source_id, source_release_id, source_record_id, source_attributes
  ) values (
    eco, 'Tropical & Subtropical Grasslands, Savannas & Shrublands', 'Afrotropic',
    'resolve-ecoregions', release, '9001', '{"ECO_ID": 9001, "COLOR": "#FFA77F"}'
  );

  begin
    insert into public.ecoregion_details (place_id, biome, realm, source_id)
    values (park, 'x', 'x', 'resolve-ecoregions');
    raise exception 'a conservation area got ecoregion details';
  exception
    when check_violation then
      null;
  end;
  begin
    insert into public.recognition_details (place_id, iso3, source_id)
    values (eco, array['ZWE'], 'wdpca');
    raise exception 'an ecoregion got recognition details';
  exception
    when check_violation then
      null;
  end;

  select * into summary from public.place_summaries where id = eco;
  if summary.realm is distinct from 'Afrotropic'
    or summary.place_type_id <> 'ecoregion'
    or summary.source_name is distinct from 'RESOLVE Ecoregions 2017'
    or summary.citation is null
    or summary.site_id is not null
    or summary.designation is not null
    or abs(summary.area_km2 - extensions.ST_Area(
      extensions.ST_GeomFromText(
        'POLYGON((29 -21, 31 -21, 31 -19, 29 -19, 29 -21))', 4326
      )::extensions.geography, true) / 1e6) > 1e-6 then
    raise exception 'place_summaries does not read the ecoregion: %', row_to_json(summary);
  end if;
  if not exists (select 1 from public.listed_places where id = eco) then
    raise exception 'a published ecoregion is not in listed_places';
  end if;
  if (
    select realm from public.place_summaries where id = park
  ) is distinct from 'Terrestrial' then
    raise exception 'a conservation area lost its realm';
  end if;

  perform set_config('role', 'anon', true);
  if not exists (select 1 from public.ecoregion_details where place_id = eco)
    or not exists (select 1 from public.place_summaries where id = eco and realm = 'Afrotropic') then
    raise exception 'anon cannot read a published ecoregion''s details';
  end if;
  begin
    insert into public.ecoregion_details (place_id, biome, realm, source_id)
    values (eco, 'x', 'x', 'resolve-ecoregions');
    raise exception 'anon inserted ecoregion details';
  exception
    when insufficient_privilege then
      null;
  end;
  perform set_config('role', 'postgres', true);

  update public.places set publication_status = 'draft' where id = eco;
  perform set_config('role', 'anon', true);
  if exists (select 1 from public.ecoregion_details where place_id = eco) then
    raise exception 'anon read the details of a draft ecoregion';
  end if;
  perform set_config('role', 'postgres', true);
end $$;

-- Stats Ledger task 07: the dominant-pressure sprouts and stats ----------------------

do $$
declare
  pilot uuid := pg_temp.fixture_id('fixture-pilot');
  current_boundary uuid;
  pressure_run uuid;
  boundary_area double precision;
begin
  if (select count(*) from public.sprouts where id like 'pressure-%') <> 11
    or exists (
      select 1 from public.sprouts as s
      where s.id like 'pressure-%'
        and (select count(*) from public.sprout_sources as ss where ss.sprout_id = s.id) <> 14
    )
    or (select period_start from public.sprouts where id = 'pressure-2019-v1') <> date '2019-01-01'
    or (select count(*) from public.stats where id like 'dominant\_%\_area') <> 14
    or exists (select 1 from public.stats where id like 'dominant\_%' and unit <> 'km2') then
    raise exception 'the dominant-pressure sprouts, their sources or the 14 stats are not registered';
  end if;

  select id into current_boundary
  from public.place_boundaries where place_id = pilot and is_current;

  -- As the run's load does: one run a year, the non-zero rows, the selections.
  insert into public.stat_runs (
    sprout_id, stat_method_id, selection, boundary_count, status, started_at, finished_at
  ) values (
    'pressure-2019-v1', 'area-weighted-ledger-v1', '{}', 1, 'succeeded', now(), now()
  ) returning id into pressure_run;
  insert into public.place_stats (
    stat_run_id, sprout_id, stat_method_id, place_id, boundary_id, stat_id,
    period_start, period_end, value, calculated_at
  ) values
    (pressure_run, 'pressure-2019-v1', 'area-weighted-ledger-v1', pilot, current_boundary,
     'dominant_roads_area', date '2019-01-01', date '2019-12-31', 2.5, now()),
    (pressure_run, 'pressure-2019-v1', 'area-weighted-ledger-v1', pilot, current_boundary,
     'dominant_none_area', date '2019-01-01', date '2019-12-31', 97.5, now());
  insert into public.stat_selections (stat_id, period_start, sprout_id, stat_method_id)
  select id, date '2019-01-01', 'pressure-2019-v1', 'area-weighted-ledger-v1'
  from public.stats where id like 'dominant\_%\_area';

  perform set_config('role', 'anon', true);
  if (select count(*) from public.place_stats_preferred
      where place_id = pilot and stat_id like 'dominant\_%') <> 2
    or (select value from public.place_stats_preferred
        where place_id = pilot and stat_id = 'dominant_roads_area') <> 2.5 then
    raise exception 'anon does not read the stored dominant-pressure rows of a place';
  end if;
  perform set_config('role', 'postgres', true);

  -- Stats Ledger task 10: the list's Intact percent. Open water is Intact.
  insert into public.place_stats (
    stat_run_id, sprout_id, stat_method_id, place_id, boundary_id, stat_id,
    period_start, period_end, value, calculated_at
  ) values
    (pressure_run, 'pressure-2019-v1', 'area-weighted-ledger-v1', pilot, current_boundary,
     'dominant_water_area', date '2019-01-01', date '2019-12-31', 10, now());
  if exists (select 1 from public.place_intact_percent where place_id = pilot) then
    raise exception 'place_intact_percent changed before a refresh';
  end if;
  begin
    perform set_config('role', 'anon', true);
    perform public.refresh_place_intact_percent();
    raise exception 'anon refreshed place_intact_percent';
  exception
    when insufficient_privilege then
      null;
  end;
  perform set_config('role', 'service_role', true);
  perform public.refresh_place_intact_percent();
  perform set_config('role', 'postgres', true);

  -- The classes count 110 km², under 90% of the pilot's boundary: Hansen has no land
  -- data over most of it, so Intact is the area less the 2.5 km² of roads.
  select area_km2 into boundary_area from public.place_boundaries where id = current_boundary;
  if 110 >= 0.9 * boundary_area then
    raise exception 'the pilot boundary is too small for the Intact estimate check';
  end if;
  if (select abs(percent - 100 * (boundary_area - 2.5) / boundary_area)
      from public.place_intact_percent where place_id = pilot) > 1e-9
    or not (select estimated from public.place_intact_percent where place_id = pilot) then
    raise exception 'place_intact_percent does not estimate Intact from the area where the classes fall short';
  end if;

  -- Scaled to 110% of the area, the classes cover the place, and Intact is counted.
  update public.place_stats set value = value * boundary_area / 100
  where place_id = pilot and stat_id like 'dominant\_%' escape '\'
    and period_start = date '2019-01-01';
  perform set_config('role', 'service_role', true);
  perform public.refresh_place_intact_percent();
  perform set_config('role', 'postgres', true);
  if (select abs(percent - 100 * 107.5 / 110) from public.place_intact_percent where place_id = pilot)
      > 1e-9
    or (select estimated from public.place_intact_percent where place_id = pilot)
    or (select year from public.place_intact_percent where place_id = pilot) <> 2019
    or exists (select 1 from public.place_intact_percent where place_id <> pilot) then
    raise exception 'place_intact_percent is not no pressure and water over every class';
  end if;

  perform set_config('role', 'anon', true);
  if (select intact_percent from public.place_window(array['conservation_area'], p_intact_min => 97))
      is distinct from (select percent from public.place_intact_percent where place_id = pilot)
    or (select place_window_count(array['conservation_area'], p_intact_min => 0, p_intact_max => 100))
      <> (select place_window_count(array['conservation_area']))
    or (select array_agg(id) from public.place_window(array['conservation_area'], p_intact_min => 97))
      is distinct from array[pilot]
    or exists (select 1 from public.place_window(array['conservation_area'], p_intact_min => 98))
    or (select place_window_count(array['conservation_area'], p_intact_max => 98)) <> 1
    or (select cardinality(place_kept_ids(array['conservation_area'], p_intact_min => 97))) <> 1
    or (select place_rank(array['conservation_area'], pilot, p_sort => 'intact-asc')) <> 0
    or (select (array_agg(id))[2] from public.place_window(array['conservation_area'], p_sort => 'intact-desc'))
      = pilot
    or (select intact_bins[40] from public.place_filter_stats(array['conservation_area'])) <> 1
    or (select sum(n) from unnest((select intact_bins from public.place_filter_stats(array['conservation_area']))) as n) <> 1 then
    raise exception 'the list reads do not filter, sort or bin by Intact';
  end if;
  perform set_config('role', 'postgres', true);
end $$;

\echo records fixture ok
rollback;
