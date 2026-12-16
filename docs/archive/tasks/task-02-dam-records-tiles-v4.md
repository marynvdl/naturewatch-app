# Task 02 — Dam records and slim tiles v4

Parcel: [Dam Years](../../parcels/dam-years.md).

Repositories: both. naturewatch-app adds the `dams` migration. naturewatch-analysis builds the records, loads them and publishes the v4 tiles. Each has its own pull request, and each links the other. Start only after task 01 has merged: done on 14 December 2026 (analysis #62, app #523).

## Goal

Every dam in the v3 water archive gets a `dam_id`, one point and a barrier class. Each dam with a name, a year or Global Dam Watch data gets a row in the hosted `dams` table, with its year from the first source that has one. `gs://nature-watch-tiles/water/2026-10/v5/water.pmtiles` carries the slim shapes and one point per dam. The app catalog stays on v3 until task 03.

## Facts already stored

- **The rules** are in the draft recipe `cookbook/recipes/dam-records-v1.yaml` in naturewatch-analysis: sources in year order, the `dam_id` rule, the point rule (4 px, at least to zoom 9), the match distances, the barrier rule and the card fields. The sample's code is in `dams/` (`model.py`, `barrier.py`, `match.py`, `sources.py`, `properties.py`), with counts and checks in `dams/README.md`.
- **Inputs.** The v3 seed is `gs://nature-watch-bucket/seeds/water/overture/2026-10-21.0/v3/`, with the infrastructure seed `.../seeds/infrastructure/overture/2026-10-21.0/` and the Global Dam Watch seed `.../seeds/dams/gdw/1.0/`. The sample's downloads are in `data/dams/` on the laptop: Wikidata (34 MB), the South Africa register (hand download, no positions), the US National Inventory of Dams (70 MB) and Norway's NVE dams (88 MB).
- **The v3 tiles job** is `water/batch.py` and `water/tiles.py`: one spot `e2-standard-8` on the places Tippecanoe 2.79.0 image. It took 40 minutes and about $0.10. Its run record is in `water/README.md`.
- **Expected cost** (in `cookbook/README.md`, 12 December 2026): records $0.05–0.10, the load $0 from the laptop, v4 tiles $0.07–0.21. The table holds about 100,000 rows (60,000–200,000), about 50 MB.
- **The database.** `sources` has text ids and a `licence_id`, and a `wikidata` row already exists. Tables follow `docs/database/design.md`, with `created_at`, `updated_at` and the `set_updated_at()` trigger. Migrations reach the hosted database through `supabase db push --linked`.
- **Choices made on 14 December 2026, when this file was written:**
  - `year_source` references `sources`.
  - The build reads the Overture stream and river lines for the barrier's stream test.
  - The loader is `dams/load.py` in naturewatch-analysis.
  - A Global Dam Watch "built before" year is kept in its own column, `before_year`.

## Do this

### naturewatch-app

1. **Migration** `supabase/migrations/<timestamp>_dams.sql`:
   - `public.dams`, keyed by `dam_id` (text, checked as `gdw:<digits>` or `osm:<n|w|r><digits>`). Its other columns are:
     - `name`, `other_names` (text array), `river` and `iso3`;
     - `since`, `before_year`, `year_source` (references `sources`) and `year_url`;
     - `barrier`, checked as `full`, `partial`, `offstream` or `unknown`;
     - `height_m`, `capacity_mcm`, `power_mw`, `main_use`, `operator`, `owner` and `wikipedia`;
     - `created_at` and `updated_at`, with the trigger.

     Check that `since` and `before_year` are not both set. Add a comment on the table and its columns.
   - `sources` rows for Global Dam Watch v1.0, OpenStreetMap via Overture, and the South Africa, US and Norway registers, with the recipe's licences and citations. Add any licence `licences` lacks.
   - Row security on: `select` for `anon` and `authenticated`, and no write grant. Only the owner loads rows. Admin writes come with `dam_edits` in task 04.
   - Do not add an audit trigger: the load would write one audit row per dam. Edits will be audited in task 04.
2. **Docs.** Add the table to `docs/database/design.md`, and in `docs/blueprint.md` name the table and the records object. Leave the catalog, the v4 tiles and `docs/user/` to task 03.
3. **Local check.** Apply the migration on the local stack. Run pytest for `supabase/`, and check that `anon` can select from `dams` but cannot insert.

### naturewatch-analysis

4. **Recipe.** Make `dam-records-v1` no longer a draft. Name the records object `gs://nature-watch-bucket/seeds/dams/records/2026-10/v1/`, the v4 tiles object, and the stream lines as an input. Add a tiles recipe `dams-2026-10-v4` (or a v4 `tiles` block, matching the v3 pattern) that names `dam-records-v1` and `water-works-2026-10-v1`.
5. **Records job** (`dams/batch.py`, reusing `water/batch.py` helpers):
   - Per 10° block, run the v3 dam rules, then the `dam_id`, point and barrier rules. Read the block's Overture `base/water` stream and river lines for the stream test, filtered by bounding box, as the v3 water seed did, without storing them.
   - A dam that crosses a block edge belongs to the block that holds its point. Check that no `dam_id` appears twice.
   - One merge task then matches Wikidata and the three registers, applies the year order, and writes the per-block records (all dams: `dam_id`, point, `barrier`, `since`, `area_km2`, `named`) and the `dams` rows (dams with a name, a year or Global Dam Watch data). It records the counts per source and class.
   - The register and Wikidata files go to the job from the bucket: upload them once to `gs://nature-watch-bucket/seeds/dams/sources/` with their dates.
6. **Pilot.** Run block `30S_030E` (Kruger) on Batch, and the six South Africa blocks if the job allows. Compare the counts with `dams/README.md`: dams, ids, points by last zoom, barrier classes (now with streams), and years per source. Write a revised cost.
7. **Loader** `dams/load.py`, with `counts`, `load` and `check` against `DATABASE_URL`:
   - `load` writes all rows in one transaction, replacing the rows of an earlier load.
   - `check` is read-only. It compares the row count, the years per source and the barrier classes with the records, and confirms that `anon` reads a row.
   - Try it on the local stack first, with the pilot rows.
8. **Tiles job** (`water/tiles.py` for v4, or `dams/tiles.py` if the change is large):
   - Reservoirs, walls from zoom 10, and points carry only `dam_id`, `since`, `barrier`, `named` and `area_km2`.
   - Each point gets the Tippecanoe `maxzoom` from the point rule.
   - Unnamed OpenStreetMap walls without a row keep `kind` and `source`. `works` keeps its v3 cards, and a weir gets `barrier: partial`.
   - Run a pilot on `30S_030E` to scratch, and render Kruger at zooms 7, 10 and 13 from it.
9. **Full runs, after approval.** Run the records job, then the hosted migration (`supabase db push --linked`, a dry run first), the hosted `load` and `check`, then the tiles job. Do not wait for a job in the chat: record each job id, its output, the status command and the cancel command in `dams/README.md`, then return.
10. **Records.** In `dams/README.md`, record the run, the counts, the hosted check and the renders. Record the cost of each job in `cookbook/README.md` against the estimate, delete the scratch, and confirm that no job is left running.
11. **Tests** in `dams/` cover the block-edge rule, the stream test, the year order with `before_year`, the merge, and the tile properties, on fixtures without network.

## Stop for approval

Stop once, after steps 6–8 are tried on the pilot. Show:
- the pilot counts against the sample;
- the barrier classes with streams;
- the Kruger renders from the v4 pilot;
- the local load and check;
- the revised cost.

Approval then covers:
- the full records and tiles jobs;
- the hosted migration;
- the hosted load.

## Do not

- Do not change the app catalog, the map or `docs/user/`; that is task 03. v3 stays published and read.
- Do not add `dam_edits`, an admin write path, name search, end years or Global Surface Water.
- Do not overwrite or delete the v3 seed, sprout or tiles.
- Do not push the migration, or load the hosted table, before the approval above.
- Do not add a GitHub workflow that starts on push.

## Done when

- The hosted `dams` table holds the rows, `check` passes, and `anon` can read it but not write.
- `water/2026-10/v5/water.pmtiles` is published with one point per dam and the slim properties. It replaces v4, which lost 46% of its dots at zoom 7; the small dots now start at zoom 8. Its run and cost are recorded, with the scratch deleted.
- `docs/database/design.md` and `docs/blueprint.md` name the table and objects.
- App pytest for `supabase/` passes, and `python -m pytest dams` and `python -m pytest cookbook` each pass in their own session.
- One pull request into `develop` here and one into `main` in naturewatch-analysis, each linking the other. Claude merges neither.

## How to work

Branch `feat/task-02-dam-records-tiles-v4` in both repos: from `develop` here, from `main` in naturewatch-analysis. Read `../naturewatch-analysis/CLAUDE.md` first and use the analysis venv. Approving this file approves:
- the local migration;
- the upload of the source files to the bucket, about 200 MB;
- the Batch pilots, under $0.05.

Do this task only. Do not commit secrets, and do not add AI or tool attribution.
