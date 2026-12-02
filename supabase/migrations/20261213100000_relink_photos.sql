-- An admin who links a photograph that the place already has as suggested, withdrawn, or
-- rejected approves that link instead of being refused. Only an approved link refuses a
-- second one. A withdrawn link is not shown on the place, so before this an admin could
-- not add a photograph the pipeline had withdrawn. docs/database/design.md describes the
-- functions.

-- As in Molding Places task 05, and an existing link that is not approved is approved,
-- with the caption and alt text given, last in the gallery, and main when the place has
-- none. Its review note is cleared. The pipeline and score stay as a record of where the
-- photograph was found.
create or replace function public.place_images_insert(
  p_place_id uuid,
  p_image_id uuid,
  p_caption text,
  p_alt_text text
)
returns public.place_images
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  current_status text;
  link public.place_images;
begin
  if nullif(btrim(coalesce(p_alt_text, '')), '') is null then
    raise exception 'A photograph needs alt text.' using errcode = '22023';
  end if;
  select status into current_status from public.place_images
  where place_id = p_place_id and image_id = p_image_id
  for update;
  if current_status = 'approved' then
    raise exception 'This photograph is already linked to the place.' using errcode = '23505';
  end if;

  if current_status is null then
    insert into public.place_images (
      place_id, image_id, status, suggested_by_user, reviewed_by, reviewed_at,
      caption, alt_text, is_primary, gallery_position
    )
    values (
      p_place_id, p_image_id, 'approved', actor, actor, now(),
      nullif(btrim(coalesce(p_caption, '')), ''), btrim(p_alt_text),
      not exists (
        select 1 from public.place_images where place_id = p_place_id and is_primary
      ),
      coalesce((
        select max(gallery_position) from public.place_images
        where place_id = p_place_id and status = 'approved'
      ), 0) + 1
    )
    returning * into link;
    return link;
  end if;

  update public.place_images
  set status = 'approved',
      reviewed_by = actor,
      reviewed_at = now(),
      review_note = null,
      caption = nullif(btrim(coalesce(p_caption, '')), ''),
      alt_text = btrim(p_alt_text),
      is_primary = not exists (
        select 1 from public.place_images where place_id = p_place_id and is_primary
      ),
      gallery_position = coalesce((
        select max(gallery_position) from public.place_images
        where place_id = p_place_id and status = 'approved'
      ), 0) + 1
  where place_id = p_place_id and image_id = p_image_id
  returning * into link;
  return link;
end;
$$;
