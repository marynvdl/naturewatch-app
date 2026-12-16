-- Dam Years task 04: an admin sets a dam's year or barrier, and an approved edit applies at once.
-- dam_edits, submit_dam_edit(), review_dam_edit(), admin_dam_edit_list(), and the public approved_dam_edits().
-- The analysis merge reads approved edits before every other source.
-- Table in design.md §4.8, access rules in §6.

create table public.dam_edits (
  id uuid primary key default gen_random_uuid(),
  dam_id text not null,
  field text not null,
  value text not null,
  source_url text,
  note text,
  lon double precision not null,
  lat double precision not null,
  barrier_shown text not null,
  replaced jsonb,
  review_status text not null default 'submitted',
  submitted_by uuid references public.profiles (id) on delete set null,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dam_edits_dam_id_format check (dam_id ~ '^(gdw:[0-9]+|osm:[nwr][0-9]+)$'),
  constraint dam_edits_field_check check (field in ('since', 'barrier')),
  constraint dam_edits_value_check check (
    case field
      when 'since' then value ~ '^([1-9][0-9]{0,2}|1[0-9]{3}|20[0-9]{2}|2100)$'
      else value in ('full', 'partial', 'offstream', 'unknown')
    end
  ),
  constraint dam_edits_source_url_format
    check (source_url ~* '^https?://[^[:space:]]+$' and char_length(source_url) <= 2000),
  constraint dam_edits_has_reason
    check (source_url is not null or (field = 'barrier' and note is not null)),
  constraint dam_edits_note_length check (char_length(note) <= 1000 and btrim(note) <> ''),
  constraint dam_edits_lon_range check (lon between -180 and 180),
  constraint dam_edits_lat_range check (lat between -90 and 90),
  constraint dam_edits_barrier_shown_check
    check (barrier_shown in ('full', 'partial', 'offstream', 'unknown')),
  constraint dam_edits_replaced_object
    check (replaced is null or jsonb_typeof(replaced) = 'object'),
  constraint dam_edits_review_note_length
    check (char_length(review_note) <= 500 and btrim(review_note) <> ''),
  constraint dam_edits_review_status_check
    check (review_status in ('submitted', 'approved', 'rejected'))
);

comment on table public.dam_edits is
  'A year or barrier an admin set for a dam. Once approved it is written to dams, and the next records build puts it before every source.';
comment on column public.dam_edits.dam_id is
  'dams.dam_id. No foreign key: a load replaces every dams row, and most dams have none.';
comment on column public.dam_edits.lon is
  'Where the dam was clicked, so the review list can fly to it. With lat.';
comment on column public.dam_edits.barrier_shown is
  'The barrier on the card when the edit was made. A dam without a row has it only in the map tiles.';
comment on column public.dam_edits.replaced is
  'While approved: the dams values the edit replaced, for setting it back. {} when the dam had no row. Null otherwise.';

create unique index dam_edits_one_approved_idx
  on public.dam_edits (dam_id, field) where review_status = 'approved';
create index dam_edits_status_idx on public.dam_edits (review_status, created_at desc);

create trigger dam_edits_set_updated_at
before update on public.dam_edits
for each row execute function public.set_updated_at();

create trigger audit_dam_edits
after insert or update or delete on public.dam_edits
for each row execute function public.audit_row('id');

-- RPCs -----------------------------------------------------------------------------------

-- Approves or rejects an edit, or sets it back to submitted, and keeps the dams row in step.
create function public.review_dam_edit(
  p_id uuid,
  p_status text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  edit public.dam_edits;
  older public.dam_edits;
  dam public.dams;
  before jsonb;
  submitted boolean := p_status = 'submitted';
begin
  if not (select public.has_role('admin')) then
    raise exception 'Only an admin can review a dam edit.' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('submitted', 'approved', 'rejected') then
    raise exception 'The status must be submitted, approved, or rejected.'
      using errcode = '22023';
  end if;
  select * into edit from public.dam_edits where id = p_id;
  if not found then
    raise exception 'No dam edit has id %', p_id using errcode = 'P0002';
  end if;
  -- One review at a time for a dam, so two approvals cannot cross.
  perform pg_advisory_xact_lock(hashtextextended('dam_edits:' || edit.dam_id, 0));
  select * into edit from public.dam_edits where id = p_id for update;
  if edit.review_status = p_status then
    raise exception 'This edit is already %.', p_status using errcode = '22023';
  end if;

  if p_status = 'approved' then
    select * into older from public.dam_edits
    where dam_id = edit.dam_id and field = edit.field and review_status = 'approved'
    for update;
    if found then
      before := older.replaced;
      update public.dam_edits
      set review_status = 'rejected', replaced = null, reviewed_at = now(),
        reviewed_by = (select auth.uid()), review_note = 'Replaced by a newer edit'
      where id = older.id;
    else
      select * into dam from public.dams where dam_id = edit.dam_id for update;
      before := case
        when not found then '{}'::jsonb
        when edit.field = 'since' then jsonb_build_object(
          'since', dam.since, 'before_year', dam.before_year,
          'year_source', dam.year_source, 'year_url', dam.year_url)
        else jsonb_build_object('barrier', dam.barrier)
      end;
    end if;
    insert into public.dams (dam_id, barrier) values (edit.dam_id, edit.barrier_shown)
    on conflict (dam_id) do nothing;
    if edit.field = 'since' then
      update public.dams
      set since = edit.value::integer, before_year = null,
        year_source = 'nature-watch-checked', year_url = edit.source_url
      where dam_id = edit.dam_id;
    else
      update public.dams set barrier = edit.value where dam_id = edit.dam_id;
    end if;
  elsif edit.review_status = 'approved' then
    if edit.field = 'since' then
      update public.dams
      set since = (edit.replaced ->> 'since')::integer,
        before_year = (edit.replaced ->> 'before_year')::integer,
        year_source = edit.replaced ->> 'year_source',
        year_url = edit.replaced ->> 'year_url'
      where dam_id = edit.dam_id;
    else
      update public.dams
      set barrier = coalesce(edit.replaced ->> 'barrier', edit.barrier_shown)
      where dam_id = edit.dam_id;
    end if;
  end if;

  update public.dam_edits
  set review_status = p_status,
    replaced = before,
    reviewed_by = case when submitted then null else (select auth.uid()) end,
    reviewed_at = case when submitted then null else now() end,
    review_note = nullif(btrim(coalesce(p_note, '')), '')
  where id = p_id;

  -- A row that only held edits goes when the last of them does. A loaded row has a name, a year or a gdw id.
  if p_status <> 'approved' then
    delete from public.dams as d
    where d.dam_id = edit.dam_id
      and d.name is null and d.since is null and d.before_year is null
      and d.dam_id not like 'gdw:%'
      and not exists (
        select 1 from public.dam_edits as e
        where e.dam_id = d.dam_id and e.review_status = 'approved'
      );
  end if;
end;
$$;

comment on function public.review_dam_edit(uuid, text, text) is
  'Admin only. Approves a dam edit and writes it to dams, rejects it, or sets it back to submitted and restores the old values.';

-- Stores an edit and returns its id. With p_approve it is approved in the same transaction.
create function public.submit_dam_edit(
  p_dam_id text,
  p_field text,
  p_value text,
  p_source_url text,
  p_note text,
  p_lon double precision,
  p_lat double precision,
  p_barrier_shown text,
  p_approve boolean default false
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
    raise exception 'Only an admin can edit a dam.' using errcode = '42501';
  end if;
  insert into public.dam_edits (
    dam_id, field, value, source_url, note, lon, lat, barrier_shown, submitted_by
  )
  values (
    p_dam_id, p_field, btrim(p_value),
    nullif(btrim(coalesce(p_source_url, '')), ''),
    nullif(btrim(coalesce(p_note, '')), ''),
    p_lon, p_lat, p_barrier_shown, (select auth.uid())
  )
  returning id into saved;
  if p_approve then
    perform public.review_dam_edit(saved, 'approved');
  end if;
  return saved;
end;
$$;

comment on function public.submit_dam_edit(
  text, text, text, text, text, double precision, double precision, text, boolean
) is
  'Admin only. Stores a year or barrier for a dam, approved at once when asked, and returns its id.';

-- Edits with any of the statuses, newest first, with the dam's name and the value before.
create function public.admin_dam_edit_list(
  p_statuses text[],
  p_limit integer,
  p_offset integer
)
returns table (
  id uuid,
  dam_id text,
  name text,
  field text,
  value text,
  old_value text,
  source_url text,
  note text,
  lon double precision,
  lat double precision,
  review_status text,
  review_note text,
  created_at timestamptz,
  reviewed_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.has_role('admin')) then
    raise exception 'Only an admin can read dam edits.' using errcode = '42501';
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
  select e.id, e.dam_id, d.name, e.field, e.value,
    case
      when e.field = 'since' and e.review_status = 'approved' then e.replaced ->> 'since'
      when e.field = 'since' then d.since::text
      when e.review_status = 'approved'
        then coalesce(e.replaced ->> 'barrier', e.barrier_shown)
      else coalesce(d.barrier, e.barrier_shown)
    end,
    e.source_url, e.note, e.lon, e.lat, e.review_status, e.review_note,
    e.created_at, e.reviewed_at, count(*) over ()
  from public.dam_edits as e
  left join public.dams as d on d.dam_id = e.dam_id
  where e.review_status = any (p_statuses)
  order by e.created_at desc, e.id
  limit p_limit
  offset p_offset;
end;
$$;

comment on function public.admin_dam_edit_list(text[], integer, integer) is
  'Admin only. Dam edits with any of the statuses, newest first. old_value is what an approved edit replaced, else what the dam has now.';

-- What the map needs of approved edits. No note, link or person. One JSON value, so the API's row limit cannot cut it.
create function public.approved_dam_edits()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object('dam_id', e.dam_id, 'field', e.field, 'value', e.value)
      order by e.dam_id, e.field
    ), '[]'::jsonb)
  from public.dam_edits as e
  where e.review_status = 'approved';
$$;

comment on function public.approved_dam_edits() is
  'The approved dam years and barriers, for the map to draw over its tiles. Public.';

-- Access ---------------------------------------------------------------------------------

alter table public.dam_edits enable row level security;

revoke all on table public.dam_edits from public, anon, authenticated;
grant select on table public.dam_edits to authenticated;
grant select, insert, update, delete on table public.dam_edits to service_role;

create policy dam_edits_select_admin
  on public.dam_edits for select to authenticated
  using ((select public.has_role('admin')));

revoke all on function public.review_dam_edit(uuid, text, text) from public, anon, authenticated;
grant execute on function public.review_dam_edit(uuid, text, text) to authenticated;
revoke all on function public.submit_dam_edit(
  text, text, text, text, text, double precision, double precision, text, boolean
) from public, anon, authenticated;
grant execute on function public.submit_dam_edit(
  text, text, text, text, text, double precision, double precision, text, boolean
) to authenticated;
revoke all on function public.admin_dam_edit_list(text[], integer, integer)
  from public, anon, authenticated;
grant execute on function public.admin_dam_edit_list(text[], integer, integer) to authenticated;
revoke all on function public.approved_dam_edits() from public;
grant execute on function public.approved_dam_edits() to anon, authenticated;
