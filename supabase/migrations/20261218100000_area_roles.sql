-- Management Units task 01: the role of a conservation area.
-- places.area_role says whether an area is a management unit or an additional
-- designation on one. The unit is read from the confirmed overlaps links. The list
-- and the map show units; search finds both. Decision record 25.

-- The role ------------------------------------------------------------------------------
alter table public.places add column area_role text;

comment on column public.places.area_role is
  'What a conservation area is on the map: management_unit, or additional_designation, another legal status on ground that has a unit. Null for other place types.';

grant select (area_role) on public.places to anon, authenticated;

-- The backfill is not an edit, so updated_at stays.
alter table public.places disable trigger places_set_updated_at;
update public.places set area_role = 'management_unit' where place_type_id = 'conservation_area';
alter table public.places enable trigger places_set_updated_at;

create function public.places_fill_area_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.area_role := case
    when new.place_type_id = 'conservation_area' then coalesce(new.area_role, 'management_unit')
  end;
  return new;
end;
$$;

revoke all on function public.places_fill_area_role() from public, anon, authenticated;

create trigger places_fill_area_role
before insert or update of place_type_id, area_role on public.places
for each row execute function public.places_fill_area_role();

alter table public.places add constraint places_area_role_check check (
  case
    when place_type_id = 'conservation_area' then
      area_role is not null and area_role in ('management_unit', 'additional_designation')
    else area_role is null
  end
);

create index places_additional_designation_idx
  on public.places (id) where area_role = 'additional_designation';

create trigger audit_places_area_role
after update on public.places
for each row
when (old.area_role is distinct from new.area_role)
execute function public.audit_row('id');

-- The unit under an additional designation ------------------------------------------------
create function public.has_management_unit(p_place_id uuid, p_except_link_id uuid default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.place_relationships as r
    join public.places as unit
      on unit.id = case when r.subject_place_id = p_place_id
        then r.object_place_id else r.subject_place_id end
    where p_place_id in (r.subject_place_id, r.object_place_id)
      and r.relationship_type_id = 'overlaps'
      and r.status = 'confirmed'
      and r.retired_at is null
      and r.id is distinct from p_except_link_id
      and unit.publication_status = 'published'
      and unit.area_role = 'management_unit'
  );
$$;

comment on function public.has_management_unit(uuid, uuid) is
  'Whether a confirmed overlaps link, other than the one given, joins this place to a published management unit.';

revoke all on function public.has_management_unit(uuid, uuid) from public, anon, authenticated;

-- Refuses a change that leaves a published additional designation without a unit.
create function public.check_designations_have_unit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ends uuid[];
  orphan text;
begin
  if tg_table_name = 'places' then
    select array_agg(case when r.subject_place_id = new.id
      then r.object_place_id else r.subject_place_id end) || new.id
    into ends
    from public.place_relationships as r
    where new.id in (r.subject_place_id, r.object_place_id)
      and r.relationship_type_id = 'overlaps'
      and r.status = 'confirmed'
      and r.retired_at is null;
    ends := coalesce(ends, array[new.id]);
  else
    ends := array[old.subject_place_id, old.object_place_id];
  end if;
  select places.name into orphan
  from public.places
  where places.id = any (ends)
    and places.publication_status = 'published'
    and places.area_role = 'additional_designation'
    and not public.has_management_unit(places.id)
  order by places.name
  limit 1;
  if orphan is not null then
    raise exception '% is an additional designation, and this would leave it without a management unit. Make it a management unit first.', orphan
      using errcode = '23514';
  end if;
  return null;
end;
$$;

revoke all on function public.check_designations_have_unit() from public, anon, authenticated;

create trigger places_designations_have_unit
after update on public.places
for each row
when (
  old.publication_status is distinct from new.publication_status
  or old.area_role is distinct from new.area_role
)
execute function public.check_designations_have_unit();

create trigger place_relationships_designations_have_unit
after update on public.place_relationships
for each row
when (
  old.relationship_type_id = 'overlaps'
  and old.status = 'confirmed'
  and old.retired_at is null
  and (new.status <> 'confirmed' or new.retired_at is not null)
)
execute function public.check_designations_have_unit();

create function public.set_area_role(p_place_id uuid, p_role text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  place public.places;
begin
  if not (select public.has_role('admin')) then
    raise exception 'Only an admin can change the role of an area.' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('management_unit', 'additional_designation') then
    raise exception 'The role must be management_unit or additional_designation.'
      using errcode = '22023';
  end if;
  select * into place from public.places where places.id = p_place_id for update;
  if not found then
    raise exception 'No place has this id.' using errcode = 'P0002';
  end if;
  if place.place_type_id <> 'conservation_area' or place.publication_status <> 'published' then
    raise exception 'Only a published conservation area has a role to change.'
      using errcode = '22023';
  end if;
  if p_role = 'additional_designation' and not public.has_management_unit(p_place_id) then
    raise exception 'An additional designation needs a confirmed overlap with a management unit.'
      using errcode = '22023';
  end if;
  update public.places set area_role = p_role
  where places.id = p_place_id and places.area_role <> p_role;
  return p_role;
end;
$$;

comment on function public.set_area_role(uuid, text) is
  'Admin only. Makes a published conservation area a management unit or an additional designation. The second needs a confirmed overlaps link to a published management unit.';

revoke all on function public.set_area_role(uuid, text) from public, anon, authenticated;
grant execute on function public.set_area_role(uuid, text) to authenticated;

create function public.additional_designation_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(places.id order by places.id), '{}'::uuid[])
  from public.places
  where places.area_role = 'additional_designation'
    and places.publication_status = 'published';
$$;

comment on function public.additional_designation_ids() is
  'Ids of published additional designations, which the map leaves out of the places it lists until the tiles carry the role.';

revoke all on function public.additional_designation_ids() from public;
grant execute on function public.additional_designation_ids() to anon, authenticated, service_role;

-- The decisions --------------------------------------------------------------------------
create function public.replaced_by_reason(p_other_place_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select left('Replaced by ' || coalesce(places.name, places.id::text), 80)
  from public.places
  where places.id = p_other_place_id;
$$;

comment on function public.replaced_by_reason(uuid) is
  'The reason a Replaced decision gives the hidden place: "Replaced by <name>", cut to 80 characters. Used by review_overlap.';

revoke all on function public.replaced_by_reason(uuid) from public, anon, authenticated;

-- As in 20261210100000_overlap_review.sql, with replaced and additional_designation.
-- p_hide_place_id is the end the decision is about.
create or replace function public.review_overlap(
  p_link_id uuid,
  p_decision text,
  p_hide_place_id uuid default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  link public.place_relationships;
  link_status text;
  kept_id uuid;
  reason text;
  hidden record;
begin
  if not (select public.has_role('admin')) then
    raise exception 'Only an admin can review a link.' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in (
    'keep', 'not_related', 'same_place', 'replaced', 'additional_designation', 'undo'
  ) then
    raise exception 'The decision must be keep, not_related, same_place, replaced, additional_designation, or undo.'
      using errcode = '22023';
  end if;
  select * into link
  from public.place_relationships as r
  where r.id = p_link_id
  for update;
  if not found then
    raise exception 'No link has this id.' using errcode = 'P0002';
  end if;
  if link.retired_at is not null then
    raise exception 'This link is retired.' using errcode = '22023';
  end if;

  if p_decision <> 'undo' then
    if link.status <> 'proposed' then
      raise exception 'This link has been reviewed. Choose Back to review first.'
        using errcode = '22023';
    end if;
  end if;

  if p_decision in ('same_place', 'replaced', 'additional_designation') then
    if link.relationship_type_id <> 'overlaps' then
      raise exception 'This decision needs two overlapping conservation areas.'
        using errcode = '22023';
    end if;
    if (
      select count(*) from public.places
      where places.id in (link.subject_place_id, link.object_place_id)
        and places.place_type_id = 'conservation_area'
    ) <> 2 then
      raise exception 'This decision needs two overlapping conservation areas.'
        using errcode = '22023';
    end if;
    if p_hide_place_id is null
      or p_hide_place_id not in (link.subject_place_id, link.object_place_id) then
      raise exception 'The place must be one end of the link.' using errcode = '22023';
    end if;
    kept_id := case when p_hide_place_id = link.subject_place_id
      then link.object_place_id else link.subject_place_id end;
    if p_decision <> 'same_place' and not exists (
      select 1 from public.places
      where places.id = kept_id
        and places.publication_status = 'published'
        and places.area_role = 'management_unit'
    ) then
      raise exception 'The other place must be a management unit on the map.'
        using errcode = '22023';
    end if;
  end if;

  if p_decision in ('same_place', 'replaced') then
    reason := case p_decision
      when 'replaced' then public.replaced_by_reason(kept_id)
      else public.same_place_reason(kept_id)
    end;
    update public.places
    set publication_status = 'withdrawn',
      withdrawal_reason = reason,
      withdrawal_note = null,
      withdrawn_by = actor,
      withdrawn_at = now()
    where places.id = p_hide_place_id
      and places.publication_status = 'published';
    if not found then
      raise exception 'Only a published place can be hidden.' using errcode = '22023';
    end if;
    update public.place_boundaries as b
    set stats_eligibility = 'excluded',
      stats_eligibility_reason = reason,
      stats_eligibility_set_by = actor,
      stats_eligibility_set_at = now()
    where b.place_id = p_hide_place_id
      and b.is_current;
  end if;

  if p_decision = 'additional_designation' then
    -- The link first, then the role: the role needs a confirmed link to a unit.
    update public.place_relationships as r
    set status = 'confirmed', reviewed_by = actor
    where r.id = p_link_id;
    perform public.set_area_role(p_hide_place_id, 'additional_designation');
  end if;

  if p_decision = 'undo' then
    if link.origin <> 'derived' then
      raise exception 'Only a derived link goes back to review.' using errcode = '22023';
    end if;
    if link.status = 'proposed' then
      raise exception 'This link is not reviewed yet.' using errcode = '22023';
    end if;
    -- After Same place or Replaced: show the hidden end again, and put its boundary
    -- back to review.
    if link.relationship_type_id = 'overlaps' and link.status = 'confirmed' then
      for hidden in
        select places.id as place_id,
          places.withdrawal_reason as reason
        from public.places
        cross join lateral (
          select case when places.id = link.subject_place_id
            then link.object_place_id else link.subject_place_id end as id
        ) as other
        where places.id in (link.subject_place_id, link.object_place_id)
          and places.publication_status = 'withdrawn'
          and places.withdrawal_reason in (
            public.same_place_reason(other.id), public.replaced_by_reason(other.id)
          )
      loop
        update public.places
        set publication_status = 'published',
          withdrawal_reason = null,
          withdrawal_note = null,
          withdrawn_by = null,
          withdrawn_at = null
        where places.id = hidden.place_id;
        update public.place_boundaries as b
        set stats_eligibility = 'pending',
          stats_eligibility_reason = null,
          stats_eligibility_set_by = actor,
          stats_eligibility_set_at = now()
        where b.place_id = hidden.place_id
          and b.is_current
          and b.stats_eligibility = 'excluded'
          and b.stats_eligibility_reason = hidden.reason;
      end loop;
      -- An additional designation is a unit again, unless another link joins it to one.
      update public.places
      set area_role = 'management_unit'
      where places.id in (link.subject_place_id, link.object_place_id)
        and places.area_role = 'additional_designation'
        and not public.has_management_unit(places.id, p_link_id);
    end if;
  end if;

  update public.place_relationships as r
  set status = case p_decision
      when 'keep' then 'confirmed'
      when 'same_place' then 'confirmed'
      when 'replaced' then 'confirmed'
      when 'additional_designation' then 'confirmed'
      when 'not_related' then 'rejected'
      else 'proposed'
    end,
    reviewed_by = actor
  where r.id = p_link_id
  returning r.status into link_status;
  return link_status;
end;
$$;

comment on function public.review_overlap(uuid, text, uuid) is
  'Admin only. One decision on an active link: keep (confirmed), not_related (rejected), or, for an overlaps link between two conservation areas, about the given end: same_place or replaced (confirmed, and that end hidden from the map and left out of Stats), or additional_designation (confirmed, and that end an additional designation of the other). undo puts a reviewed derived link back to proposed and reverses the decision. Returns the link''s status.';

-- The reads ------------------------------------------------------------------------------
-- As in 20261126100000_place_cleanup.sql, with area_role last. listed_places keeps
-- every row: the Stats Pipeline and the photo queue read it.
create or replace view public.place_summaries
with (security_invoker = true)
as
select
  places.id,
  coalesce(curation.display_name, places.name) as name,
  places.place_type_id,
  boundary.area_km2,
  boundary.bbox_west,
  boundary.bbox_south,
  boundary.bbox_east,
  boundary.bbox_north,
  (
    select min(ids.source_record_id)
    from public.place_source_ids as ids
    where ids.place_id = places.id
      and ids.id_kind = 'wdpa_site_pid'
      and ids.match_status = 'confirmed'
  ) as site_pid,
  coalesce(details.source_record_id, recognition.source_record_id) as site_id,
  coalesce(curation.designation, details.designation, recognition.designation) as designation,
  details.iucn_category,
  array_to_string(coalesce(curation.iso3, details.iso3, recognition.iso3), ';') as iso3,
  coalesce(details.realm, recognition.realm) as realm,
  sources.title as source_name,
  source_releases.released_on as release_month,
  source_releases.citation,
  curation.tagline,
  curation.description,
  places.name as source_place_name,
  coalesce(details.designation, recognition.designation) as source_designation,
  array_to_string(coalesce(details.iso3, recognition.iso3), ';') as source_iso3,
  places.publication_status,
  places.area_role
from public.places
join public.place_boundaries as boundary
  on boundary.place_id = places.id
  and boundary.is_current
left join public.conservation_area_details as details on details.place_id = places.id
left join public.recognition_details as recognition on recognition.place_id = places.id
left join public.place_curations as curation on curation.place_id = places.id
left join public.sources on sources.id = boundary.source_id
left join public.source_releases on source_releases.id = boundary.source_release_id
where places.publication_status in ('published', 'withdrawn');

create or replace view public.listed_places
with (security_invoker = true)
as
select *
from public.place_summaries
where place_summaries.publication_status = 'published'
  and (
    place_summaries.place_type_id <> 'conservation_area'
    or (place_summaries.realm = 'Terrestrial' and place_summaries.area_km2 >= 10)
  );

drop function public.places_in_extent(text[], double precision, double precision, double precision, double precision);

create function public.places_in_extent(
  p_place_types text[],
  west double precision,
  south double precision,
  east double precision,
  north double precision
)
returns table (
  id uuid,
  name text,
  place_type_id text,
  designation text,
  iso3 text,
  area_km2 double precision,
  source_place_name text,
  area_role text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    listed.id,
    listed.name,
    listed.place_type_id,
    listed.designation,
    listed.iso3,
    listed.area_km2,
    listed.source_place_name,
    listed.area_role
  from public.listed_places as listed
  where listed.place_type_id = any (p_place_types)
    and listed.bbox_south <= north
    and listed.bbox_north >= south
    and (
      case
        when west <= east then
          listed.bbox_west <= east and listed.bbox_east >= west
        else
          listed.bbox_west <= east or listed.bbox_east >= west
      end
    );
$$;

comment on function public.places_in_extent(text[], double precision, double precision, double precision, double precision) is
  'Listed places of the given types whose current boundary box meets a map view. Does not return geometry.';
revoke all on function public.places_in_extent(text[], double precision, double precision, double precision, double precision) from public;
grant execute on function public.places_in_extent(text[], double precision, double precision, double precision, double precision) to anon, authenticated, service_role;

-- As in 20261210100000_overlap_review.sql, with the role.
create or replace function public.place_matched(p_place_types text[], p_search text, p_search_prefix boolean, p_size_min double precision, p_size_max double precision, p_crop_min double precision, p_crop_max double precision, p_west double precision, p_south double precision, p_east double precision, p_north double precision, p_ecoregion_ids uuid[], p_photo_suggestions boolean DEFAULT false, p_boundary_review text DEFAULT NULL::text, p_overlap_review text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, name text, place_type_id text, designation text, iso3 text, area_km2 double precision, cropland_percent double precision)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  needle text;
  crop_whole boolean;
  has_extent boolean;
  ecoregions_whole boolean;
  review_ids uuid[];
  link_ids uuid[];
  with_designations boolean;
begin
  needle := nullif(btrim(coalesce(p_search, '')), '');
  if needle is not null then
    needle := replace(replace(replace(needle, '\', '\\'), '%', '\%'), '_', '\_');
    needle := case when p_search_prefix then needle || '%' else '%' || needle || '%' end;
  end if;
  crop_whole := coalesce(p_crop_min, 0) <= 0 and coalesce(p_crop_max, 100) >= 100;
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

  -- Browsing lists management units. A search, or an admin's review filter, also
  -- finds the additional designations.
  with_designations := needle is not null or review_ids is not null or link_ids is not null;

  if has_extent then
    return query
    select
      extent.id,
      extent.name,
      extent.place_type_id,
      extent.designation,
      extent.iso3,
      extent.area_km2,
      crops.percent
    from public.places_in_extent(p_place_types, p_west, p_south, p_east, p_north) as extent
    left join public.place_crops_percent as crops on crops.place_id = extent.id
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
      crops.percent
    from public.listed_places as listed
    left join public.place_crops_percent as crops on crops.place_id = listed.id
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
      and (with_designations or listed.area_role is distinct from 'additional_designation');
  end if;
end;
$function$;

-- As in 20261128100000_ecoregion_filter.sql. The charts follow the list without a search.
create or replace function public.place_filter_stats(
  p_place_types text[],
  p_ecoregion_ids uuid[] default null
)
returns table (
  place_count bigint,
  size_min double precision,
  size_max double precision,
  size_bins integer[],
  cropland_bins integer[]
)
language sql
stable
security invoker
set search_path = public
as $$
  with figured as (
    select
      listed.area_km2,
      crops.percent as cropland_percent
    from public.listed_places as listed
    left join public.place_crops_percent as crops on crops.place_id = listed.id
    where listed.place_type_id = any (p_place_types)
      and listed.area_role is distinct from 'additional_designation'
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
    ) as cropland_bins
  from ends;
$$;
