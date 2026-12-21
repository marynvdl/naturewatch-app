-- Backlog Bits task 08: licences that do not allow reuse, for photographs used with
-- permission. Such a photograph is shown only on the places it was added to.
-- Tables in design.md §4.3 and §4.5.

alter table public.licences
  add column allows_reuse boolean not null default true,
  -- A licence without a public text, such as used-with-permission, has no URL.
  alter column url drop not null;

comment on column public.licences.allows_reuse is
  'False for a licence that only lets Nature Watch show the work, such as used-with-permission. Such a photograph is linked to the places it was added to only.';

insert into public.licences (
  id, title, url, requires_attribution, share_alike, allows_commercial, allows_reuse
)
values
  ('used-with-permission', 'Used with permission', null, true, false, false, false),
  ('all-rights-reserved', 'All rights reserved', null, true, false, false, false);

-- Keeps a photograph whose licence does not allow reuse to the place it was added to:
-- no link to a second place, whether an admin, Use here, or a suggestion adds it.
create function public.place_images_restricted()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.images as i
    join public.licences as l on l.id = i.licence_id
    where i.id = new.image_id and not l.allows_reuse
  ) and exists (
    select 1 from public.place_images
    where image_id = new.image_id and place_id <> new.place_id
  ) then
    raise exception 'This photograph is used with a licence that keeps it to its own place.'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

comment on function public.place_images_restricted() is
  'Trigger: refuses to link a photograph whose licence does not allow reuse to a second place.';

create trigger place_images_restricted
before insert or update of place_id, image_id on public.place_images
for each row execute function public.place_images_restricted();

-- Stores an image, or finds the stored copy by sha256 or source record, and links it
-- to the place as approved. The keys of p_image are image columns plus caption and
-- alt_text. A licence that does not allow reuse needs an upload with its source page.
create or replace function public.add_place_image(p_place_id uuid, p_image jsonb)
returns public.place_images
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowed text[] := array[
    'storage_path', 'external_url', 'source_id', 'source_record_id', 'source_url',
    'creator_name', 'credit_text', 'licence_id', 'sha256', 'width', 'height',
    'caption', 'alt_text'
  ];
  unknown text;
  image public.images;
  reusable boolean;
begin
  perform public.place_images_check(p_place_id);
  if p_image is null or jsonb_typeof(p_image) <> 'object' then
    raise exception 'The image must be a JSON object.' using errcode = '22023';
  end if;
  select key into unknown from jsonb_object_keys(p_image) as key
  where key <> all (allowed) limit 1;
  if unknown is not null then
    raise exception 'Unknown field: %', unknown using errcode = '22023';
  end if;
  if not exists (select 1 from public.sources where id = p_image ->> 'source_id') then
    raise exception 'Unknown source: %', p_image ->> 'source_id' using errcode = '22023';
  end if;
  select allows_reuse into reusable from public.licences where id = p_image ->> 'licence_id';
  if not found then
    raise exception 'Unknown licence: %', p_image ->> 'licence_id' using errcode = '22023';
  end if;
  if not reusable then
    if p_image ->> 'source_id' <> 'sooty-earth-contributors' then
      raise exception 'Only an upload can be used with this licence.' using errcode = '22023';
    end if;
    if coalesce(p_image ->> 'source_url', '') !~* '^https?://[^[:space:]]+$' then
      raise exception 'A photograph used with this licence needs the address of its source page.'
        using errcode = '22023';
    end if;
  end if;

  select * into image from public.images
  where (p_image ->> 'sha256' is not null and sha256 = p_image ->> 'sha256')
     or (p_image ->> 'source_record_id' is not null
         and source_id = p_image ->> 'source_id'
         and source_record_id = p_image ->> 'source_record_id')
  limit 1;

  if not found then
    insert into public.images (
      storage_path, external_url, source_id, source_record_id, source_url,
      creator_name, credit_text, licence_id, uploaded_by, sha256, width, height
    )
    values (
      p_image ->> 'storage_path', p_image ->> 'external_url', p_image ->> 'source_id',
      p_image ->> 'source_record_id', p_image ->> 'source_url',
      btrim(p_image ->> 'creator_name'), p_image ->> 'credit_text',
      p_image ->> 'licence_id', (select auth.uid()), p_image ->> 'sha256',
      (p_image ->> 'width')::integer, (p_image ->> 'height')::integer
    )
    returning * into image;
  elsif image.image_status <> 'active' then
    raise exception 'This photograph was removed.' using errcode = '22023';
  end if;

  return public.place_images_insert(
    p_place_id, image.id, p_image ->> 'caption', p_image ->> 'alt_text'
  );
end;
$$;
