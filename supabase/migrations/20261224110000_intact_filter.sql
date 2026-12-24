-- Stats Ledger task 10: filter and sort the places list by Intact.
--
-- Intact is the ground with no pressure mapped, open water included, as a percent of
-- the place in the latest year of the dominant pressure, as the profile's ring shows it.
-- Read through place_stats_preferred for every place it is too slow for the list, so
-- the list reads a materialized copy, one row a place, refreshed by the pressure load.
-- The list reads take p_intact_min and p_intact_max, last, and return intact_percent.
-- A range of 0 to 100 keeps every place, with a figure or not. Bodies are otherwise as
-- in 20261219100000_designation_country_filter.sql.

-- Building the view reads every place's dominant rows for one year: a few minutes on the
-- hosted database. The year is a scalar subquery, so the read is by index on that year
-- alone; as a join it read every year's rows.
set statement_timeout = 0;

create materialized view public.place_intact_percent
as
select
  preferred.place_id,
  extract(year from preferred.period_start)::integer as year,
  100 * coalesce(sum(preferred.value) filter (
    where preferred.stat_id in ('dominant_none_area', 'dominant_water_area')
  ), 0) / sum(preferred.value) as percent
from public.place_stats_preferred as preferred
where preferred.stat_id like 'dominant\_%' escape '\'
  -- The latest year the dominant pressure is selected for.
  and preferred.period_start = (
    select max(selection.period_start)
    from public.stat_selections as selection
    where selection.stat_id like 'dominant\_%' escape '\'
  )
group by preferred.place_id, preferred.period_start
having sum(preferred.value) > 0;

create unique index place_intact_percent_place_id_key
  on public.place_intact_percent (place_id);

comment on materialized view public.place_intact_percent is
  'Intact percent per place: no pressure mapped and open water, of every dominant-pressure class, in the latest selected year, from place_stats_preferred, for the list reads. Refreshed by refresh_place_intact_percent(), which the dominant-pressure load calls.';

revoke all on table public.place_intact_percent from public, anon, authenticated;
grant select on table public.place_intact_percent to anon, authenticated, service_role;

create function public.refresh_place_intact_percent()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  refresh materialized view concurrently public.place_intact_percent;
end;
$$;

comment on function public.refresh_place_intact_percent() is
  'Refreshes place_intact_percent without blocking its readers. Call it after changing the dominant-pressure stats or their selections.';

revoke all on function public.refresh_place_intact_percent() from public, anon, authenticated;
grant execute on function public.refresh_place_intact_percent() to service_role;

drop function public.place_matched(text[],text,boolean,double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision,uuid[],boolean,text,text, text[], text[]);
drop function public.place_window(text[],text,boolean,text,double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision,integer,integer,uuid[],boolean,text,text, text[], text[]);
drop function public.place_window_count(text[],text,boolean,double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision,uuid[],boolean,text,text, text[], text[]);
drop function public.place_rank(text[],uuid,text,boolean,text,double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision,uuid[],boolean,text,text, text[], text[]);
drop function public.place_kept_ids(text[],double precision,double precision,double precision,double precision,uuid[],boolean,text,text, text[], text[]);
drop function public.place_extent(text[],double precision,double precision,uuid[],boolean,text,text, text[], text[]);
drop function public.place_filter_stats(text[],uuid[], text[], text[]);

CREATE FUNCTION public.place_matched(p_place_types text[], p_search text, p_search_prefix boolean, p_size_min double precision, p_size_max double precision, p_crop_min double precision, p_crop_max double precision, p_west double precision, p_south double precision, p_east double precision, p_north double precision, p_ecoregion_ids uuid[], p_photo_suggestions boolean DEFAULT false, p_boundary_review text DEFAULT NULL::text, p_overlap_review text DEFAULT NULL::text, p_iso3 text[] DEFAULT NULL::text[], p_designations text[] DEFAULT NULL::text[], p_intact_min double precision DEFAULT NULL::double precision, p_intact_max double precision DEFAULT NULL::double precision)
 RETURNS TABLE(id uuid, name text, place_type_id text, designation text, iso3 text, area_km2 double precision, cropland_percent double precision, intact_percent double precision)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  needle text;
  crop_whole boolean;
  intact_whole boolean;
  has_extent boolean;
  ecoregions_whole boolean;
  review_ids uuid[];
  link_ids uuid[];
  with_designations boolean;
  countries_whole boolean;
  designation_keys text[];
begin
  needle := nullif(btrim(coalesce(p_search, '')), '');
  if needle is not null then
    needle := replace(replace(replace(needle, '\', '\\'), '%', '\%'), '_', '\_');
    needle := case when p_search_prefix then needle || '%' else '%' || needle || '%' end;
  end if;
  crop_whole := coalesce(p_crop_min, 0) <= 0 and coalesce(p_crop_max, 100) >= 100;
  intact_whole := coalesce(p_intact_min, 0) <= 0 and coalesce(p_intact_max, 100) >= 100;
  has_extent :=
    p_west is not null
    and p_south is not null
    and p_east is not null
    and p_north is not null;
  ecoregions_whole := coalesce(cardinality(p_ecoregion_ids), 0) = 0;
  review_ids := case
    when p_boundary_review is null then null
    else public.boundary_review_place_ids(p_boundary_review)
  end;
  link_ids := case
    when p_overlap_review is null then null
    else public.overlap_review_place_ids(p_overlap_review)
  end;

  countries_whole := coalesce(cardinality(p_iso3), 0) = 0;
  -- Null when no designation is chosen.
  designation_keys := (
    select array_agg(lower(btrim(chosen))) from unnest(p_designations) as chosen
  );

  -- Browsing lists management units. A search, a chosen designation, or an admin's
  -- review filter also finds the additional designations.
  with_designations := needle is not null or designation_keys is not null
    or review_ids is not null or link_ids is not null;

  if has_extent then
    return query
    select
      extent.id,
      extent.name,
      extent.place_type_id,
      extent.designation,
      extent.iso3,
      extent.area_km2,
      crops.percent,
      intact.percent
    from public.places_in_extent(p_place_types, p_west, p_south, p_east, p_north) as extent
    left join public.place_crops_percent as crops on crops.place_id = extent.id
    left join public.place_intact_percent as intact on intact.place_id = extent.id
    where (
        needle is null
        or extent.name ilike needle escape '\'
        or extent.source_place_name ilike needle escape '\'
      )
      and (p_size_min is null or extent.area_km2 >= p_size_min)
      and (p_size_max is null or extent.area_km2 <= p_size_max)
      and (
        crop_whole
        or (
          crops.percent is not null
          and crops.percent >= coalesce(p_crop_min, 0)
          and crops.percent <= coalesce(p_crop_max, 100)
        )
      )
      and (
        intact_whole
        or (
          intact.percent is not null
          and intact.percent >= coalesce(p_intact_min, 0)
          and intact.percent <= coalesce(p_intact_max, 100)
        )
      )
      and (
        ecoregions_whole
        or exists (
          select 1
          from public.place_relationships as link
          where link.subject_place_id = extent.id
            and link.relationship_type_id = 'located_in'
            and link.status = 'confirmed'
            and link.retired_at is null
            and link.object_place_id = any (p_ecoregion_ids)
        )
      )
      and (
        not coalesce(p_photo_suggestions, false)
        or exists (
          select 1
          from public.place_images as photo
          where photo.place_id = extent.id
            and photo.status = 'suggested'
        )
      )
      and (review_ids is null or extent.id = any (review_ids))
      and (link_ids is null or extent.id = any (link_ids))
      and (countries_whole or string_to_array(extent.iso3, ';') && p_iso3)
      and (
        designation_keys is null
        or extent.place_type_id <> 'conservation_area'
        or lower(btrim(extent.designation)) = any (designation_keys)
      )
      and (with_designations or extent.area_role is distinct from 'additional_designation');
  else
    return query
    select
      listed.id,
      listed.name,
      listed.place_type_id,
      listed.designation,
      listed.iso3,
      listed.area_km2,
      crops.percent,
      intact.percent
    from public.listed_places as listed
    left join public.place_crops_percent as crops on crops.place_id = listed.id
    left join public.place_intact_percent as intact on intact.place_id = listed.id
    where listed.place_type_id = any (p_place_types)
      and (
        needle is null
        or listed.name ilike needle escape '\'
        or listed.source_place_name ilike needle escape '\'
      )
      and (p_size_min is null or listed.area_km2 >= p_size_min)
      and (p_size_max is null or listed.area_km2 <= p_size_max)
      and (
        crop_whole
        or (
          crops.percent is not null
          and crops.percent >= coalesce(p_crop_min, 0)
          and crops.percent <= coalesce(p_crop_max, 100)
        )
      )
      and (
        intact_whole
        or (
          intact.percent is not null
          and intact.percent >= coalesce(p_intact_min, 0)
          and intact.percent <= coalesce(p_intact_max, 100)
        )
      )
      and (
        ecoregions_whole
        or exists (
          select 1
          from public.place_relationships as link
          where link.subject_place_id = listed.id
            and link.relationship_type_id = 'located_in'
            and link.status = 'confirmed'
            and link.retired_at is null
            and link.object_place_id = any (p_ecoregion_ids)
        )
      )
      and (
        not coalesce(p_photo_suggestions, false)
        or exists (
          select 1
          from public.place_images as photo
          where photo.place_id = listed.id
            and photo.status = 'suggested'
        )
      )
      and (review_ids is null or listed.id = any (review_ids))
      and (link_ids is null or listed.id = any (link_ids))
      and (countries_whole or string_to_array(listed.iso3, ';') && p_iso3)
      and (
        designation_keys is null
        or listed.place_type_id <> 'conservation_area'
        or lower(btrim(listed.designation)) = any (designation_keys)
      )
      and (with_designations or listed.area_role is distinct from 'additional_designation');
  end if;
end;
$function$;

comment on function public.place_matched(text[],text,boolean,double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision,uuid[],boolean,text,text, text[], text[], double precision, double precision) is
  'Listed places of the given types that match the list search, size, cropland, Intact, optional extent, optional ecoregions, and, when asked, have suggested photographs, a boundary in a review view, or a proposed link of a kind. A place matches an ecoregion through a confirmed located_in link. Only an admin sees suggested photographs, boundary reviews, and proposed links. A place matches a country by any of its codes. A chosen designation narrows conservation areas only, and includes the additional designations.';
revoke all on function public.place_matched(text[],text,boolean,double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision,uuid[],boolean,text,text, text[], text[], double precision, double precision) from public;
grant execute on function public.place_matched(text[],text,boolean,double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision,uuid[],boolean,text,text, text[], text[], double precision, double precision) to anon, authenticated, service_role;

CREATE FUNCTION public.place_window(p_place_types text[], p_search text DEFAULT ''::text, p_search_prefix boolean DEFAULT false, p_sort text DEFAULT 'size-desc'::text, p_size_min double precision DEFAULT NULL::double precision, p_size_max double precision DEFAULT NULL::double precision, p_crop_min double precision DEFAULT 0, p_crop_max double precision DEFAULT 100, p_west double precision DEFAULT NULL::double precision, p_south double precision DEFAULT NULL::double precision, p_east double precision DEFAULT NULL::double precision, p_north double precision DEFAULT NULL::double precision, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0, p_ecoregion_ids uuid[] DEFAULT NULL::uuid[], p_photo_suggestions boolean DEFAULT false, p_boundary_review text DEFAULT NULL::text, p_overlap_review text DEFAULT NULL::text, p_iso3 text[] DEFAULT NULL::text[], p_designations text[] DEFAULT NULL::text[], p_intact_min double precision DEFAULT NULL::double precision, p_intact_max double precision DEFAULT NULL::double precision)
 RETURNS TABLE(id uuid, name text, place_type_id text, designation text, iso3 text, area_km2 double precision, cropland_percent double precision, intact_percent double precision, total_count bigint)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  sort_id text;
  page_limit integer;
  page_offset integer;
begin
  sort_id := case p_sort
    when 'name' then 'name'
    when 'size-asc' then 'size-asc'
    when 'cropland-desc' then 'cropland-desc'
    when 'cropland-asc' then 'cropland-asc'
    when 'intact-desc' then 'intact-desc'
    when 'intact-asc' then 'intact-asc'
    else 'size-desc'
  end;
  page_limit := least(greatest(coalesce(p_limit, 50), 1), 50);
  page_offset := greatest(coalesce(p_offset, 0), 0);

  return query
  with matched as (
    select *
    from public.place_matched(
      p_place_types,
      p_search,
      p_search_prefix,
      p_size_min,
      p_size_max,
      p_crop_min,
      p_crop_max,
      p_west,
      p_south,
      p_east,
      p_north,
      p_ecoregion_ids,
      p_photo_suggestions,
      p_boundary_review,
      p_overlap_review,
      p_iso3,
      p_designations,
      p_intact_min,
      p_intact_max
    )
  ),
  counted as (
    select count(*)::bigint as n from matched
  )
  select
    matched.id,
    matched.name,
    matched.place_type_id,
    matched.designation,
    matched.iso3,
    matched.area_km2,
    matched.cropland_percent,
    matched.intact_percent,
    counted.n
  from matched
  cross join counted
  order by
    case
      when sort_id in ('size-desc', 'size-asc') and matched.area_km2 is null then 1
      when sort_id in ('cropland-desc', 'cropland-asc') and matched.cropland_percent is null then 1
      when sort_id in ('intact-desc', 'intact-asc') and matched.intact_percent is null then 1
      else 0
    end,
    case sort_id when 'name' then matched.name end,
    case sort_id
      when 'size-desc' then -matched.area_km2
      when 'size-asc' then matched.area_km2
      when 'cropland-desc' then -matched.cropland_percent
      when 'cropland-asc' then matched.cropland_percent
      when 'intact-desc' then -matched.intact_percent
      when 'intact-asc' then matched.intact_percent
    end,
    matched.name,
    matched.id
  limit page_limit offset page_offset;
end;
$function$;

comment on function public.place_window(text[],text,boolean,text,double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision,integer,integer,uuid[],boolean,text,text, text[], text[], double precision, double precision) is
  'Up to 50 matching listed places of the given types from an offset, with the number that match.';
revoke all on function public.place_window(text[],text,boolean,text,double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision,integer,integer,uuid[],boolean,text,text, text[], text[], double precision, double precision) from public;
grant execute on function public.place_window(text[],text,boolean,text,double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision,integer,integer,uuid[],boolean,text,text, text[], text[], double precision, double precision) to anon, authenticated, service_role;

CREATE FUNCTION public.place_window_count(p_place_types text[], p_search text DEFAULT ''::text, p_search_prefix boolean DEFAULT false, p_size_min double precision DEFAULT NULL::double precision, p_size_max double precision DEFAULT NULL::double precision, p_crop_min double precision DEFAULT 0, p_crop_max double precision DEFAULT 100, p_west double precision DEFAULT NULL::double precision, p_south double precision DEFAULT NULL::double precision, p_east double precision DEFAULT NULL::double precision, p_north double precision DEFAULT NULL::double precision, p_ecoregion_ids uuid[] DEFAULT NULL::uuid[], p_photo_suggestions boolean DEFAULT false, p_boundary_review text DEFAULT NULL::text, p_overlap_review text DEFAULT NULL::text, p_iso3 text[] DEFAULT NULL::text[], p_designations text[] DEFAULT NULL::text[], p_intact_min double precision DEFAULT NULL::double precision, p_intact_max double precision DEFAULT NULL::double precision)
 RETURNS bigint
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select count(*)::bigint
  from public.place_matched(
    p_place_types,
    p_search,
    p_search_prefix,
    p_size_min,
    p_size_max,
    p_crop_min,
    p_crop_max,
    p_west,
    p_south,
    p_east,
    p_north,
    p_ecoregion_ids,
    p_photo_suggestions,
      p_boundary_review,
      p_overlap_review,
      p_iso3,
      p_designations,
      p_intact_min,
      p_intact_max
  );
$function$;

comment on function public.place_window_count(text[],text,boolean,double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision,uuid[],boolean,text,text, text[], text[], double precision, double precision) is
  'How many listed places of the given types match the list query.';
revoke all on function public.place_window_count(text[],text,boolean,double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision,uuid[],boolean,text,text, text[], text[], double precision, double precision) from public;
grant execute on function public.place_window_count(text[],text,boolean,double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision,uuid[],boolean,text,text, text[], text[], double precision, double precision) to anon, authenticated, service_role;

CREATE FUNCTION public.place_rank(p_place_types text[], p_id uuid, p_search text DEFAULT ''::text, p_search_prefix boolean DEFAULT false, p_sort text DEFAULT 'size-desc'::text, p_size_min double precision DEFAULT NULL::double precision, p_size_max double precision DEFAULT NULL::double precision, p_crop_min double precision DEFAULT 0, p_crop_max double precision DEFAULT 100, p_west double precision DEFAULT NULL::double precision, p_south double precision DEFAULT NULL::double precision, p_east double precision DEFAULT NULL::double precision, p_north double precision DEFAULT NULL::double precision, p_ecoregion_ids uuid[] DEFAULT NULL::uuid[], p_photo_suggestions boolean DEFAULT false, p_boundary_review text DEFAULT NULL::text, p_overlap_review text DEFAULT NULL::text, p_iso3 text[] DEFAULT NULL::text[], p_designations text[] DEFAULT NULL::text[], p_intact_min double precision DEFAULT NULL::double precision, p_intact_max double precision DEFAULT NULL::double precision)
 RETURNS bigint
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  sort_id text;
  found_position bigint;
begin
  sort_id := case p_sort
    when 'name' then 'name'
    when 'size-asc' then 'size-asc'
    when 'cropland-desc' then 'cropland-desc'
    when 'cropland-asc' then 'cropland-asc'
    when 'intact-desc' then 'intact-desc'
    when 'intact-asc' then 'intact-asc'
    else 'size-desc'
  end;

  select ranked.list_position
  into found_position
  from (
    select
      matched.id,
      row_number() over (
        order by
          case
            when sort_id in ('size-desc', 'size-asc') and matched.area_km2 is null then 1
            when sort_id in ('cropland-desc', 'cropland-asc') and matched.cropland_percent is null then 1
            when sort_id in ('intact-desc', 'intact-asc') and matched.intact_percent is null then 1
            else 0
          end,
          case sort_id when 'name' then matched.name end,
          case sort_id
            when 'size-desc' then -matched.area_km2
            when 'size-asc' then matched.area_km2
            when 'cropland-desc' then -matched.cropland_percent
            when 'cropland-asc' then matched.cropland_percent
            when 'intact-desc' then -matched.intact_percent
            when 'intact-asc' then matched.intact_percent
          end,
          matched.name,
          matched.id
      ) - 1 as list_position
    from public.place_matched(
      p_place_types,
      p_search,
      p_search_prefix,
      p_size_min,
      p_size_max,
      p_crop_min,
      p_crop_max,
      p_west,
      p_south,
      p_east,
      p_north,
      p_ecoregion_ids,
      p_photo_suggestions,
      p_boundary_review,
      p_overlap_review,
      p_iso3,
      p_designations,
      p_intact_min,
      p_intact_max
    ) as matched
  ) as ranked
  where ranked.id = p_id;

  return found_position;
end;
$function$;

comment on function public.place_rank(text[],uuid,text,boolean,text,double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision,uuid[],boolean,text,text, text[], text[], double precision, double precision) is
  'Zero-based position of one place in the list order of the given types, or null when it does not match.';
revoke all on function public.place_rank(text[],uuid,text,boolean,text,double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision,uuid[],boolean,text,text, text[], text[], double precision, double precision) from public;
grant execute on function public.place_rank(text[],uuid,text,boolean,text,double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision,uuid[],boolean,text,text, text[], text[], double precision, double precision) to anon, authenticated, service_role;

CREATE FUNCTION public.place_kept_ids(p_place_types text[], p_size_min double precision DEFAULT NULL::double precision, p_size_max double precision DEFAULT NULL::double precision, p_crop_min double precision DEFAULT 0, p_crop_max double precision DEFAULT 100, p_ecoregion_ids uuid[] DEFAULT NULL::uuid[], p_photo_suggestions boolean DEFAULT false, p_boundary_review text DEFAULT NULL::text, p_overlap_review text DEFAULT NULL::text, p_iso3 text[] DEFAULT NULL::text[], p_designations text[] DEFAULT NULL::text[], p_intact_min double precision DEFAULT NULL::double precision, p_intact_max double precision DEFAULT NULL::double precision)
 RETURNS uuid[]
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(array_agg(matched.id), '{}'::uuid[])
  from public.place_matched(
    p_place_types,
    '',
    false,
    p_size_min,
    p_size_max,
    p_crop_min,
    p_crop_max,
    null,
    null,
    null,
    null,
    p_ecoregion_ids,
    p_photo_suggestions,
      p_boundary_review,
      p_overlap_review,
      p_iso3,
      p_designations,
      p_intact_min,
      p_intact_max
  ) as matched;
$function$;

comment on function public.place_kept_ids(text[],double precision,double precision,double precision,double precision,uuid[],boolean,text,text, text[], text[], double precision, double precision) is
  'Ids of the given types the size, cropland, Intact, ecoregion, country, designation, photo, boundary review, and link review filter keeps on the map. Search and extent do not apply.';
revoke all on function public.place_kept_ids(text[],double precision,double precision,double precision,double precision,uuid[],boolean,text,text, text[], text[], double precision, double precision) from public;
grant execute on function public.place_kept_ids(text[],double precision,double precision,double precision,double precision,uuid[],boolean,text,text, text[], text[], double precision, double precision) to anon, authenticated, service_role;

CREATE FUNCTION public.place_extent(p_place_types text[], p_size_min double precision DEFAULT NULL::double precision, p_size_max double precision DEFAULT NULL::double precision, p_ecoregion_ids uuid[] DEFAULT NULL::uuid[], p_photo_suggestions boolean DEFAULT false, p_boundary_review text DEFAULT NULL::text, p_overlap_review text DEFAULT NULL::text, p_iso3 text[] DEFAULT NULL::text[], p_designations text[] DEFAULT NULL::text[], p_intact_min double precision DEFAULT NULL::double precision, p_intact_max double precision DEFAULT NULL::double precision)
 RETURNS TABLE(west double precision, south double precision, east double precision, north double precision)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select
    min(listed.bbox_west),
    min(listed.bbox_south),
    max(listed.bbox_east),
    max(listed.bbox_north)
  from public.place_matched(
    p_place_types,
    '',
    false,
    p_size_min,
    p_size_max,
    0,
    100,
    null,
    null,
    null,
    null,
    p_ecoregion_ids,
    p_photo_suggestions,
      p_boundary_review,
      p_overlap_review,
      p_iso3,
      p_designations,
      p_intact_min,
      p_intact_max
  ) as matched
  join public.listed_places as listed on listed.id = matched.id
  having count(*) > 0;
$function$;

comment on function public.place_extent(text[],double precision,double precision,uuid[],boolean,text,text, text[], text[], double precision, double precision) is
  'West, south, east, north around the listed places of the given types that the size, Intact, ecoregion, country, designation, photo, boundary review, and link review filter keeps. No row when none is kept.';
revoke all on function public.place_extent(text[],double precision,double precision,uuid[],boolean,text,text, text[], text[], double precision, double precision) from public;
grant execute on function public.place_extent(text[],double precision,double precision,uuid[],boolean,text,text, text[], text[], double precision, double precision) to anon, authenticated, service_role;

CREATE FUNCTION public.place_filter_stats(p_place_types text[], p_ecoregion_ids uuid[] DEFAULT NULL::uuid[], p_iso3 text[] DEFAULT NULL::text[], p_designations text[] DEFAULT NULL::text[])
 RETURNS TABLE(place_count bigint, size_min double precision, size_max double precision, size_bins integer[], cropland_bins integer[], intact_bins integer[])
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with figured as (
    select
      listed.area_km2,
      crops.percent as cropland_percent,
      intact.percent as intact_percent
    from public.listed_places as listed
    left join public.place_crops_percent as crops on crops.place_id = listed.id
    left join public.place_intact_percent as intact on intact.place_id = listed.id
    where listed.place_type_id = any (p_place_types)
      and (
        coalesce(cardinality(p_designations), 0) > 0
        or listed.area_role is distinct from 'additional_designation'
      )
      and (
        coalesce(cardinality(p_iso3), 0) = 0
        or string_to_array(listed.iso3, ';') && p_iso3
      )
      and (
        coalesce(cardinality(p_designations), 0) = 0
        or listed.place_type_id <> 'conservation_area'
        or lower(btrim(listed.designation)) in (
          select lower(btrim(chosen)) from unnest(p_designations) as chosen
        )
      )
      and (
        coalesce(cardinality(p_ecoregion_ids), 0) = 0
        or exists (
          select 1
          from public.place_relationships as link
          where link.subject_place_id = listed.id
            and link.relationship_type_id = 'located_in'
            and link.status = 'confirmed'
            and link.retired_at is null
            and link.object_place_id = any (p_ecoregion_ids)
        )
      )
  ),
  ends as (
    select
      count(*)::bigint as place_count,
      min(area_km2) as size_min,
      max(area_km2) as size_max
    from figured
  ),
  size_binned as (
    select
      case
        when ends.size_min is null or ends.size_max is null or ends.size_max <= ends.size_min then 0
        else least(
          39,
          greatest(
            0,
            floor(
              (ln(figured.area_km2) - ln(ends.size_min))
              / (ln(ends.size_max) - ln(ends.size_min))
              * 40
            )::integer
          )
        )
      end as bin
    from figured
    cross join ends
    where figured.area_km2 is not null
  ),
  crop_binned as (
    select
      least(
        39,
        greatest(0, floor(figured.cropland_percent / 100.0 * 40)::integer)
      ) as bin
    from figured
    where figured.cropland_percent is not null
  ),
  intact_binned as (
    select
      least(
        39,
        greatest(0, floor(figured.intact_percent / 100.0 * 40)::integer)
      ) as bin
    from figured
    where figured.intact_percent is not null
  )
  select
    ends.place_count,
    ends.size_min,
    ends.size_max,
    (
      select array_agg(coalesce(counts.n, 0) order by bins.bin)
      from generate_series(0, 39) as bins(bin)
      left join (
        select size_binned.bin, count(*)::integer as n
        from size_binned
        group by size_binned.bin
      ) as counts on counts.bin = bins.bin
    ) as size_bins,
    (
      select array_agg(coalesce(counts.n, 0) order by bins.bin)
      from generate_series(0, 39) as bins(bin)
      left join (
        select crop_binned.bin, count(*)::integer as n
        from crop_binned
        group by crop_binned.bin
      ) as counts on counts.bin = bins.bin
    ) as cropland_bins,
    (
      select array_agg(coalesce(counts.n, 0) order by bins.bin)
      from generate_series(0, 39) as bins(bin)
      left join (
        select intact_binned.bin, count(*)::integer as n
        from intact_binned
        group by intact_binned.bin
      ) as counts on counts.bin = bins.bin
    ) as intact_bins
  from ends;
$function$;

comment on function public.place_filter_stats(text[],uuid[], text[], text[]) is
  'Size range and histogram counts of size, cropland and Intact of the listed places of the given types, for the filter charts.';
revoke all on function public.place_filter_stats(text[],uuid[], text[], text[]) from public;
grant execute on function public.place_filter_stats(text[],uuid[], text[], text[]) to anon, authenticated, service_role;
