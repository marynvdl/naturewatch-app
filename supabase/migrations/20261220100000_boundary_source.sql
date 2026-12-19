-- A boundary's source (Management Units task 05, decision record 26).
-- submit_boundary() takes the source a boundary comes from. A source other than the
-- contributors and WDPCA needs a licence. A WDPCA boundary must be cut or edited from a
-- WDPCA boundary of the place, and takes its release and record id. The superseded
-- WDPCA version stays stored beside the preferred one, which is still the current one.

drop function public.submit_boundary(uuid, jsonb, text, uuid);

-- p_geojson is a GeoJSON Polygon or MultiPolygon geometry in WGS 84.
-- p_derived_from_boundary_id is the boundary an edit was made from, or null. It must be
-- the current boundary, or for source wdpca any WDPCA boundary of the place.
create function public.submit_boundary(
  p_place_id uuid,
  p_geojson jsonb,
  p_source_url text default null,
  p_derived_from_boundary_id uuid default null,
  p_source_id text default 'sooty-earth-contributors',
  p_source_release_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  shape extensions.geometry;
  source_link text := nullif(btrim(coalesce(p_source_url, '')), '');
  source text := coalesce(nullif(btrim(coalesce(p_source_id, '')), ''), 'sooty-earth-contributors');
  release uuid := p_source_release_id;
  record_id text;
  saved uuid;
begin
  if not (select public.has_role('admin')) then
    raise exception 'Only an admin can upload a boundary.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.places as p where p.id = p_place_id) then
    raise exception 'No place has this id.' using errcode = 'P0002';
  end if;
  perform 1 from public.places as p where p.id = p_place_id for update;
  if not exists (
    select 1 from public.place_boundaries as b where b.place_id = p_place_id and b.is_current
  ) then
    raise exception 'This place has no current boundary to replace.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.sources as s where s.id = source) then
    raise exception 'No source has this id.' using errcode = '22023';
  end if;
  if source not in ('sooty-earth-contributors', 'wdpca') and exists (
    select 1 from public.sources as s where s.id = source and s.licence_id is null
  ) then
    raise exception 'This source has no licence. Record its licence first.' using errcode = '22023';
  end if;
  if source = 'wdpca' then
    select b.source_release_id, b.source_record_id into release, record_id
    from public.place_boundaries as b
    where b.id = p_derived_from_boundary_id and b.place_id = p_place_id and b.source_id = 'wdpca';
    if not found then
      raise exception 'A WDPCA boundary must be made from a WDPCA boundary of this place.'
        using errcode = '22023';
    end if;
  elsif p_derived_from_boundary_id is not null and not exists (
    select 1 from public.place_boundaries as b
    where b.id = p_derived_from_boundary_id and b.place_id = p_place_id and b.is_current
  ) then
    raise exception 'The edit must start from this place''s current boundary.'
      using errcode = '22023';
  end if;
  if release is not null and not exists (
    select 1 from public.source_releases as r where r.id = release and r.source_id = source
  ) then
    raise exception 'This release belongs to another source.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.place_boundaries as b
    where b.place_id = p_place_id and b.review_status = 'proposed'
  ) then
    raise exception 'This place already has a proposed boundary. Approve or discard it first.'
      using errcode = '22023';
  end if;
  if source_link is not null and char_length(source_link) > 1000 then
    raise exception 'The source link can be at most 1,000 characters.' using errcode = '22023';
  end if;
  if p_geojson is null or jsonb_typeof(p_geojson) <> 'object'
     or p_geojson ->> 'type' not in ('Polygon', 'MultiPolygon') then
    raise exception 'The shape must be a GeoJSON Polygon or MultiPolygon.'
      using errcode = '22023';
  end if;
  begin
    shape := extensions.st_force2d(
      extensions.st_setsrid(extensions.st_geomfromgeojson(p_geojson::text), 4326)
    );
  exception when others then
    raise exception 'The shape is not valid GeoJSON.' using errcode = '22023';
  end;
  if extensions.st_isempty(shape) then
    raise exception 'The shape is empty.' using errcode = '22023';
  end if;
  if extensions.st_npoints(shape) > 100000 then
    raise exception 'The shape has more than 100,000 points.' using errcode = '22023';
  end if;
  if extensions.st_xmin(shape) < -180 or extensions.st_xmax(shape) > 180
     or extensions.st_ymin(shape) < -90 or extensions.st_ymax(shape) > 90 then
    raise exception 'The shape must be in longitude and latitude.' using errcode = '22023';
  end if;
  if not extensions.st_isvalid(shape) then
    raise exception 'The shape is not valid: %', extensions.st_isvalidreason(shape)
      using errcode = '22023';
  end if;

  insert into public.place_boundaries (
    place_id, version_number, geom, source_id, source_release_id, source_record_id,
    source_url, review_status, submitted_by, derived_from_boundary_id
  )
  select
    p_place_id,
    coalesce(max(b.version_number), 0) + 1,
    extensions.st_multi(shape),
    source,
    release,
    record_id,
    source_link,
    'proposed',
    (select auth.uid()),
    p_derived_from_boundary_id
  from public.place_boundaries as b
  where b.place_id = p_place_id
  returning id into saved;
  return saved;
end;
$$;
comment on function public.submit_boundary(uuid, jsonb, text, uuid, text, uuid) is
  'Admin only. Stores a valid GeoJSON Polygon or MultiPolygon of at most 100,000 points as the place''s proposed boundary, with its source and the boundary it was made from, and returns its id.';

revoke all on function public.submit_boundary(uuid, jsonb, text, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.submit_boundary(uuid, jsonb, text, uuid, text, uuid) to authenticated;
