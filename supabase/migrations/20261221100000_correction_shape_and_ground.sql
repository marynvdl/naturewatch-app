-- Backlog Bits task 06: what the ground is instead on a remove, and editing a
-- correction's shape. Table in design.md §4.7.

alter table public.layer_corrections
  add column ground_instead text,
  add constraint layer_corrections_ground_instead_check
    check (
      ground_instead is null
      or (action = 'remove'
        and ground_instead = btrim(ground_instead)
        and char_length(ground_instead) between 1 and 60)
    );

comment on column public.layer_corrections.ground_instead is
  'On a remove: what the ground is instead, such as overgrazing or rocks. Chosen from correction_ground_values() or typed.';

-- The shape checks submit_correction() and edit_correction_shape() share.
create function public.correction_shape(p_geojson jsonb)
returns extensions.geometry
language plpgsql
immutable
set search_path = ''
as $$
declare
  shape extensions.geometry;
begin
  if p_geojson is null or jsonb_typeof(p_geojson) <> 'object'
     or p_geojson ->> 'type' not in ('Polygon', 'MultiPolygon') then
    raise exception 'The shape must be a GeoJSON Polygon or MultiPolygon.'
      using errcode = '22023';
  end if;
  begin
    shape := extensions.st_setsrid(extensions.st_geomfromgeojson(p_geojson::text), 4326);
  exception when others then
    raise exception 'The shape is not valid GeoJSON.' using errcode = '22023';
  end;
  if extensions.st_isempty(shape) then
    raise exception 'The shape is empty.' using errcode = '22023';
  end if;
  if extensions.st_npoints(shape) > 5000 then
    raise exception 'The shape has more than 5,000 vertices.' using errcode = '22023';
  end if;
  if not extensions.st_isvalid(shape) then
    raise exception 'The shape is not valid: %', extensions.st_isvalidreason(shape)
      using errcode = '22023';
  end if;
  return extensions.st_multi(shape);
end;
$$;

comment on function public.correction_shape(jsonb) is
  'A GeoJSON Polygon or MultiPolygon as a valid MultiPolygon in WGS 84, or an error saying why not.';

revoke all on function public.correction_shape(jsonb) from public, anon, authenticated;

drop function public.submit_correction(text, text, jsonb, integer[], text, jsonb, text);

-- Stores a correction as submitted and returns its id. p_geojson is a GeoJSON Polygon
-- or MultiPolygon geometry in WGS 84.
create function public.submit_correction(
  p_layer_id text,
  p_layer_version text,
  p_geojson jsonb,
  p_years integer[],
  p_action text,
  p_value jsonb default null,
  p_note text default null,
  p_ground_instead text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved uuid;
begin
  if not (select public.has_role('admin')) then
    raise exception 'Only an admin can submit a correction.' using errcode = '42501';
  end if;

  insert into public.layer_corrections (
    layer_id, layer_version, geom, years, action, value, note, ground_instead, submitted_by
  )
  values (
    p_layer_id, nullif(btrim(coalesce(p_layer_version, '')), ''),
    public.correction_shape(p_geojson), p_years, p_action, p_value,
    nullif(btrim(coalesce(p_note, '')), ''),
    nullif(btrim(coalesce(p_ground_instead, '')), ''),
    (select auth.uid())
  )
  returning id into saved;
  return saved;
end;
$$;

comment on function public.submit_correction(text, text, jsonb, integer[], text, jsonb, text, text) is
  'Admin only. Stores a correction to a layer as submitted and returns its id.';

revoke all on function public.submit_correction(text, text, jsonb, integer[], text, jsonb, text, text)
  from public, anon, authenticated;
grant execute on function public.submit_correction(text, text, jsonb, integer[], text, jsonb, text, text)
  to authenticated;

-- Replaces a correction's shape, and sends it back to review.
create function public.edit_correction_shape(p_id uuid, p_geojson jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.has_role('admin')) then
    raise exception 'Only an admin can edit a correction.' using errcode = '42501';
  end if;
  update public.layer_corrections
  set geom = public.correction_shape(p_geojson),
    review_status = 'submitted',
    reviewed_by = null,
    reviewed_at = null,
    review_note = null
  where id = p_id;
  if not found then
    raise exception 'No correction has id %', p_id using errcode = 'P0002';
  end if;
end;
$$;

comment on function public.edit_correction_shape(uuid, jsonb) is
  'Admin only. Replaces a correction''s shape and sets it back to submitted, clearing its review.';

revoke all on function public.edit_correction_shape(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.edit_correction_shape(uuid, jsonb) to authenticated;

-- The values offered for what the ground is instead: the starting list, then every
-- other stored value, alphabetically.
create function public.correction_ground_values()
returns setof text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  starting text[] := array[
    'overgrazing', 'heavy grazing', 'erosion', 'cleared land', 'cropland',
    'natural vegetation', 'hillside', 'rocks'
  ];
begin
  if not (select public.has_role('admin')) then
    raise exception 'Only an admin can read corrections.' using errcode = '42501';
  end if;
  return query
  select offered.value from (
    select s.value, s.n as rank from unnest(starting) with ordinality as s (value, n)
    union
    select c.ground_instead, null
    from public.layer_corrections as c
    where c.ground_instead is not null and c.ground_instead <> all (starting)
  ) as offered
  order by offered.rank nulls last, offered.value;
end;
$$;

comment on function public.correction_ground_values() is
  'Admin only. The values offered for what the ground is instead: the starting list, then the other stored values.';

revoke all on function public.correction_ground_values() from public, anon, authenticated;
grant execute on function public.correction_ground_values() to authenticated;

drop function public.admin_correction_list(text[], integer, integer);

-- Corrections with any of the statuses, newest first, with the total.
create function public.admin_correction_list(
  p_statuses text[],
  p_limit integer,
  p_offset integer
)
returns table (
  id uuid,
  layer_id text,
  layer_version text,
  years integer[],
  action text,
  value jsonb,
  note text,
  ground_instead text,
  photo_paths text[],
  review_status text,
  review_note text,
  created_at timestamptz,
  reviewed_at timestamptz,
  geojson jsonb,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.has_role('admin')) then
    raise exception 'Only an admin can read corrections.' using errcode = '42501';
  end if;
  if p_statuses is null or cardinality(p_statuses) = 0
     or not (p_statuses <@ array['submitted', 'approved', 'rejected']) then
    raise exception 'The statuses must be submitted, approved, or rejected.'
      using errcode = '22023';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 1000 or p_offset is null or p_offset < 0 then
    raise exception 'The limit must be 1 to 1000 and the offset at least 0.'
      using errcode = '22023';
  end if;
  return query
  select c.id, c.layer_id, c.layer_version, c.years, c.action, c.value, c.note,
    c.ground_instead, c.photo_paths, c.review_status, c.review_note, c.created_at,
    c.reviewed_at, extensions.st_asgeojson(c.geom)::jsonb,
    count(*) over () as total_count
  from public.layer_corrections as c
  where c.review_status = any (p_statuses)
  order by c.created_at desc, c.id
  limit p_limit
  offset p_offset;
end;
$$;

comment on function public.admin_correction_list(text[], integer, integer) is
  'Admin only. Corrections with any of the statuses, newest first, with the polygon as GeoJSON and the total.';

revoke all on function public.admin_correction_list(text[], integer, integer)
  from public, anon, authenticated;
grant execute on function public.admin_correction_list(text[], integer, integer) to authenticated;
