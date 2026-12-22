# Task 05 — Covers and the first ledger run

Parcel: [Stats Ledger](../../parcels/stats-ledger.md).

Repository: both. naturewatch-app holds the migration, the cropland reads, this file, the parcel, the blueprint and the database design. naturewatch-analysis holds the covers, the run and their records.

## Goal

Every published, eligible place under the vertex cap has one ledger run of stats for every column, stored in `place_stats` in km² and selected in `stat_selections`. Every stat, sprout, source and the ledger method are registered. Covers and the reverse index for those boundaries are in the bucket. Problems with single boundaries are in `stat_run_issues`. The run cost is recorded.

## Facts already stored

- **The tallies** (task 04): `gs://nature-watch-bucket/tallies/<column>/0.01/v1/`, one VRT a column, 21 columns and 87 bands in km², float32, checked on 20 December 2026. `stats/ledger.py` holds `all_columns()`, `cover`, `write_cover`, `reverse_index`, `rim_pass`, `interior_sum` and `ledger_count`. The rim pass works out each rim cell's pixel coverage again for every column today.
- **The columns** and their bands: `cropland-<year>-v2` for 2015–2024 (`valid`, `crops`, with the 16 December cropland snapshot from the `-v4` recipes); `buildings-2023-v2` (`valid`, `built`); `roads-2026-10-v1` (`level_track`, `level_minor`, `level_main`, `level_major`); `railways-2026-10-v1` (3 statuses); `power-lines-2026-10-v1` (4 voltages); `power-sites-2026-10-v1` (10 sources); `water-works-2026-10-v1` (4 kinds); `dams-2026-10-v3` (2 kinds); `oil-gas-sites-2026-10-v1` (11 kinds); `mines-2026-10-v1` and `pipelines-2026-10-v1` (`any`, mines with the 19 December snapshot); `hansen-gfc-2025-v1` (`loss_2001` … `loss_2025` at 10% cover in 2000).
- **The boundaries** on 20 December 2026: 51,035 current boundaries are `eligible`, 51,030 of them on published places. 50,995 are under the cap of 100,000 vertices by their latest `vertex_count` finding, 39 ecoregions and one conservation area are over it. `check_boundaries.py` holds the cap.
- **The schema** (`20261118100000_stats.sql`): `stat_runs` has one sprout and one method a row; `place_stats` is unique on run, boundary, stat and period; `stat_selections` is keyed on stat and period; `sprouts.source_id` names one source. `stats` holds `crops_area`, `crops_percent` and `valid_coverage`. `stat_methods` holds `area-weighted-spheroid-v1`. `sprouts` holds `cropland-2024-v1` only. `sources` has `glad-annual-cropland`, `openstreetmap` and `global-dam-watch`, but not Hansen, the Buildings sources, the mines papers, Global Energy Monitor or OGIM.
- **The reads**: `place_crops_percent` reads `crops_percent` from `place_stats_preferred` with no period, and the list reads, filters and charts join it. The place profile (`frontend/naturewatch/src/places/api.ts`) reads `crops_area` and `crops_percent` for 2024. The selection for 2024 is the 22 October run on `cropland-2024-v1` (941 South Africa places).
- **The cost estimate** (`stats/README.md`, "Expected global cost", approved 19 December 2026): covers and the reverse index under one machine-hour, under $0.05, 150–300 MB of Parquet each; the run about $1–3. The database is 4,177 MB.
- **The image**: `ghcr.io/osgeo/gdal:ubuntu-small-3.11.4` has numpy 1.26.4, and the pyarrow pip installs needs numpy 2, so `write_cover` does not run there.
- **`stat_run_issues`** is designed in `docs/database/design.md` §4.4: `stat_run_id`, `boundary_id`, `outcome` (`failed` or `skipped`), `reason`, `created_at`. Only problems are stored.

## Choices made with the user (20 December 2026)

- **Stored values**: one row for each band in km², zeros included. Percents and coverages are derived in reads, not stored. Cropland stores `crops_area` and `crops_valid_area` for each year, and `place_crops_percent` derives the 2024 percent from them.
- **Sources**: a `sprout_sources` join table names every source of a sprout. Each source a recipe names gets a `sources` row, and `sprouts.source_id` is dropped once the join table holds it.

## Added after the load (22 December 2026)

The load succeeded on 21 December, and the places list on both Fly apps then timed out. `place_crops_percent` read 51,000 places through `place_stats_selected`, about 100,000 scattered pages a call (69 s, against the anonymous role's 3 s). The 2024 cropland selections were pointed back to `cropland-2024-v1`, which restored the list. The user chose to keep the percent derived, not stored, and to give the list a materialized copy:

- **`place_crops_percent`** becomes a materialized view with the same body (2024 `crops_percent` from `place_stats_preferred`), a unique index on `place_id`, and the same grants.
- **`refresh_place_crops_percent()`**, security definer, for `service_role` only, refreshes it concurrently. The load calls it after it sets the selections. A hand change to the cropland selections, a run's status or a current boundary reaches the list at the next refresh; the profile reads `place_stats_preferred` and sees it at once.
- **The profile read**, found when the ledger was selected again: `place_stats_preferred` filtered by place still read every place's 2024 cropland (over 3 s as `anon`), so the selections went back to `cropland-2024-v1` again. A third migration leads `place_stats_selected`'s latest-value key with `place_id`, joins the derived percent's valid area on the place too, and adds an index on `place_stats (place_id, stat_id, period_start)`, so a place filter reaches `place_stats`.
- **Then**: apply the migrations on the hosted database after the user's go, select the ledger for 2024 cropland again as the load does, refresh, and time the list reads as `anon` (each under 3 s, with the view under 100 ms) and the profile's cropland read for one place (under 100 ms).

## Do this

### naturewatch-app

1. **The migration**, `supabase/migrations/<timestamp>_ledger_stats.sql`:
   - `sprout_sources` (`sprout_id`, `source_id`, `source_release_id` null, primary key on sprout and source), with the release foreign key as `sprouts` has it, row-level security, grants and timestamps as the other stats tables. Copy `cropland-2024-v1`'s source into it, then drop `sprouts.source_id` and `source_release_id`.
   - `sources` rows for each source the column recipes name and `sources` lacks: Hansen GFC, Google Open Buildings 2.5D Temporal, Microsoft TEMPO, the two mines papers, the Global Energy Monitor oil and gas trackers, and OGIM, with each recipe's publisher, citation and licence.
   - The 21 `sprouts`, ids as the column ids, with title, period, `stac_href` from the recipe, and their `sprout_sources`. A cropland sprout's period is its year. Hansen's is 2001–2025.
   - The method `area-weighted-ledger-v1`: the stat is Σ (pixel spheroid area × the band's weight) over the boundary, where a cell wholly inside comes from the 0.01° float32 tally and a rim cell is counted at full resolution with the pixel's fraction inside, as `area-weighted-spheroid-v1`. Say which corrections snapshot a cropland and the mines sprout use.
   - The `stats`, all in km²: `crops_valid_area`, `built_area`, `built_valid_area`, `mines_area`, `pipelines_area`, `tree_loss_area`, and one `<theme>_<kind>_area` a kind band, such as `roads_track_area` and `oil_gas_sites_well_area`. Each description says what the band sums. Give `crops_percent` `crops_valid_area` as its denominator.
   - `stat_run_issues`, as in the design, readable as the other stats tables, inserted by `service_role` only.
   - `place_stats_preferred` adds a `crops_percent` row, `100 × crops_area / crops_valid_area` (0 when the valid area is 0), wherever both are shown for one sprout and period. The old body becomes `place_stats_selected`. `place_crops_percent` reads 2024 only. The production frontend reads the same database, so its profile and list keep their percent with no frontend change.
   - The selections are not set here. The run sets them when it succeeds, and removes the 2024 selections of the stored `crops_percent` and `valid_coverage`.
   - A second migration makes `place_crops_percent` materialized, with `refresh_place_crops_percent()`, as in "Added after the load".
2. **The profile read** stays as it is: `api.ts` reads `crops_percent` from `place_stats_preferred`.
3. **Tests**: a local `supabase db reset`, `records_fixture.sql` with checks for the derived percent, the issues and the sprout sources, the `supabase/tests` pytest, and `npx vitest run src/places src/catalog`.
4. **Docs**: `docs/database/design.md` §4.4 (`sprout_sources`, `stat_run_issues`, the derived percent, `sprouts.source_id` dropped), the blueprint's §1 stats paragraph and §5 cropland line, and the bucket row with `covers/0.01/v1/`. Record the move of the South Africa 2024 cropland selection from `cropland-2024-v1` to the ledger. `docs/user/` waits for task 06.

### naturewatch-analysis

5. **The code**, in `stats/run.py` with `stats/test_run.py`, using `stats/ledger.py` (not copies), the Batch helpers of `sprout/buildings.py`, and the database pattern of `stats/cropland.py`:
   - `select`: read the current, eligible boundaries of published places whose latest `vertex_count` is under the cap, read-only, with their id, version, place and shape. Write them to the run's prefix as Parquet, and the selection (eligibility, publication, cap, finding date, counts by place type) as JSON.
   - `covers` on Batch: for each boundary, its cover at 0.01° from `ledger.cover`, cut into 1° pieces. Write `gs://nature-watch-bucket/covers/0.01/v1/` (Parquet in groups, keyed by boundary id and version) and the reverse index beside it. A boundary already covered is skipped. Pin a pyarrow that works with the image's numpy, or install numpy 2, and check the tallies still read the same.
   - `count` on Batch: groups of boundaries in 10° block order. Each rim cell's pixel coverage is worked out once and used for all 21 columns. Interior sums read through the column VRTs. Each group writes Parquet rows (boundary, column, band, value, float64) and its issues: a boundary that fails is an issue, not a failed group. Records and skip as in `tallies.py`.
   - `check`: see step 7.
   - `load`, a Batch job reading the database URL from its secret: it refuses unless every sprout, the method and every stat are registered. In one transaction, it inserts one `stat_runs` row a column (same `batch_job_id`, the selection with the cap and the corrections snapshot, the code commit), the `place_stats` rows by `COPY`, and the issues in `stat_run_issues`. Then it sets `stat_selections` for every stat and period to the ledger sprout and method, marks the runs `succeeded`, or `partial` when there are issues, and calls `refresh_place_crops_percent()`. Anything that fails rolls back.
   - `submit` prints the plan and the cost and submits only with `--approved`. A pilot writes to the scratch prefix.
6. **Tests**, without network: one rim coverage for every column equals `ledger_count` column by column; a boundary that fails is an issue and the others are counted; the group record and skip; the rows `load` builds (stat ids, periods, one row a band, zeros kept); the selection JSON.
7. **Pilot on Batch**: covers and counts for the 941 South Africa places of the 22 October run. Approving this file approves it, expected under $0.25. Check:
   - cropland 2024 against task 03's counts with corrections, within the ledger tolerance (0.01 km² or 0.001%);
   - every column for 20 places, from small to Kruger, against a direct full-resolution count within the same tolerance;
   - the rows a place gets (87) and their bytes.
   
   Scale the seconds and the bytes to the full run.
8. **Full covers and counts.** If the scaled cost is within $4, submit both. Otherwise stop and ask. Record each job's id, output, status and cancel commands, then return. When they finish, run `check` on 20 places in other regions and every ecoregion's total against the sum of the tallies in its cover's interior plus its rim. Delete the pilot objects in scratch.
9. **Stop before the load.** Report the rows, the expected table size, the database's disk and its headroom, and the issues. Apply the app migration to the hosted database and run `load` only after the user says go.
10. **Records**: a "Ledger run" section in `stats/README.md` with the pilot, the jobs, the rows, the issues, the wall time, the database growth and the actual cost, and how to run it. Update the Stats row of `docs/pipelines.md`.

## Cost

The pilot is under $0.25. Covers are under $0.05 and the count $1–3 (the approved estimate), plus about $0.02 a month of covers in the bucket. The database grows about 2.2 GB, to about 6.4 GB. Approving this file approves the pilot, and the full covers and count if the pilot keeps them within $4. The hosted migration and load wait for step 9.

## Do not

- Do not count boundaries over the vertex cap or of unpublished places.
- Do not store percents, coverages, or any value but the 87 bands.
- Do not change the tallies, the sprouts or the corrections snapshots.
- Do not change the place profile's layout or what it shows. Task 06 does that.
- Do not retract or delete the 22 October run. Its rows stay, unselected.
- Do not add a GitHub workflow or a scheduled sweep.

## Done when

- The migration is applied locally and on the hosted database, and its tests pass.
- Covers and the reverse index are in `covers/0.01/v1/` for every selected boundary.
- The pilot check and the full check passed, or each difference is explained in the README.
- `place_stats` holds one row a band for every selected boundary, in 21 runs, with any issues in `stat_run_issues`. `stat_selections` names the ledger for every stat and period.
- The list's cropland percent and the profile's 2024 cropland read the ledger, each list read takes under 3 s as `anon`, and the frontend tests pass.
- The cost and the database growth are in `stats/README.md`, and the docs above are updated.

## How to work

Follow `CLAUDE.md` in each repo. In naturewatch-analysis, branch `data/task-05-ledger-run` from `main`, with one pull request into `main`. Here, branch `data/task-05-ledger-run` from `develop`, with one pull request into `develop`. Each links the other. Check `CPUS_ALL_REGIONS` before submitting. Run the pytest folders separately.
