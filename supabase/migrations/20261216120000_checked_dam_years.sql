-- The source of a dam year checked by hand. The dam's year_url holds the page it was checked against
-- (naturewatch-analysis cookbook/dam-values.csv). Task 03b of Dam Years.
insert into public.sources (id, source_kind, title, publisher, url)
values ('nature-watch-checked', 'publication', 'Checked by Nature Watch', 'Nature Watch', null)
on conflict (id) do nothing;
