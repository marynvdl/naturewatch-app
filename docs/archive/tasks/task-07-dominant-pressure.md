# Task 07 — Dominant pressure

Parcel: [Stats Ledger](../../parcels/stats-ledger.md).

Repository: both. naturewatch-analysis holds the dams sprout v4, the Hansen datamask seed, the dominant-pressure sprout, its tallies, the count and the load. naturewatch-app holds the migration, this file, the parcel and the blueprint. Task 06 merged in #562.

## Goal

For every place counted in task 05, one dominant pressure a pixel, for each year from 2015 to 2025, summed in km² per class and stored in `place_stats`. The classes of a place add up to the place's ground where Hansen has data, and that ground is split into land and water. The sprout records the year each class's data comes from, so the app can mark a carried year.

## Facts already stored

- **The order** (parcel, Design, chosen 22 December 2026): built, mines, oil and gas sites, power sites, dams and reservoirs, roads, railways, power lines, pipelines, water works, cropland, tree loss since 2001, else none. "None" is shown as Old-growth.
- **The sprouts**, all on the 0.00025° grid: `cropland-<year>-v2` for 2015–2024, with the corrections of the `-v4` recipes; `buildings-2023-v2` (a building share from 0 to 1); `mines-2026-10-v1` (`sources`, `since` as year − 1900, 0 undated), with the 19 December corrections snapshot; `oil-gas-sites-2026-10-v1` (`kind`, `since`); `pipelines-2026-10-v1` (`sources`, `since`); `dams-2026-10-v3` (`kind` only); and roads, railways, power lines, power sites and water works, each one Overture snapshot of 21 October 2026. Hansen: `lossyear` and `treecover2000`, with loss counted where cover in 2000 is at least 10%. Proposed pipelines and sites are not in the sprouts.
- **Dam years** are in the merged dam records of the Dam Years parcel (72,008 dams with `since`, 479 after 2016) and in tiles v6, not in the dams sprout.
- **Hansen's `datamask`** (0 no data, 1 land, 2 water) was not copied in task 02. The release is `GFC-2025-v1.13` in `gs://earthenginepartners-hansen/`.
- **The ledger**: `stats/ledger.py`, `stats/tallies.py` and `stats/run.py`. The covers for the 50,989 counted boundaries are in `covers/0.01/v1/` with `covers.json`. Method `area-weighted-ledger-v1`. The task 05 load wrote 4,436,043 rows, and the database is 6,300 MB of 16 GB.
- **The read cost of task 05** was 1,477 GiB, mostly Hansen read again under the rims (parcel, Deferred). A run is priced from the bytes its pilot reads.

## Decided

The user chose these on 22 December 2026:

- **Years.** A snapshot layer counts in every year from 2015 to 2025. Built is 2023 data, the Overture layers are October 2026 data, and cropland 2025 is 2024 data. The app shows a carried year with its own shading and "Carried from <year>", as the profile does for cropland 2025 (task 08 or task 09).
- **Layers with years count from their year:** mines, oil and gas sites, and pipelines from their sprout's `since`, and dams and reservoirs from their record's year. An undated feature counts every year. A pixel before its year falls through to the next class in the order.
- **Tree loss since 2001** in year Y means `lossyear` from 1 to Y − 2000, where `treecover2000` is at least 10%.
- **Built** means a building share of at least 0.2, the map's floor.
- **Water.** Copy Hansen's `datamask` as a seed. A pixel with no pressure is Water where the datamask says water, and Old-growth where it says land. Datamask 0 is nodata and is not counted. A pressure on water, such as a reservoir or a platform, keeps its pressure class.
- **Zero rows are left out.** For a place the run counted, a class with no row is 0 km². A place the run did not count has no rows, and its issue says why. The 87 bands of task 05 keep their zeros.
- **Temporal built and roads** and **a careful design of how the stats are shown** are added to the parcel: built and roads to Deferred, and the design as task 09.

## Do this

### naturewatch-analysis

Branch `data/task-07-dominant-pressure` from `main`.

1. **Dams sprout v4.** `cookbook/recipes/dams-2026-10-v4.yaml`: v3's `kind` band, plus a `since` band (year − 1900, 0 undated). It holds the earliest dated year of the dams and reservoirs that mark the cell, from the merged records, with the same burn rule as v3. A reservoir takes its dam's year. Check that `kind` equals v3 cell for cell. Only the dominant pressure reads v4. The ledger's dams column stays on v3.
2. **Datamask seed.** Add `datamask` to `hansen-gfc-2025-v1.yaml` as a copied layer, file names unchanged, beside the other Hansen layers. Before copying, list its tiles and bytes, and price the copy.
3. **The recipe**, `cookbook/recipes/pressure-2015-2025-v1.yaml`. It lists the input sprouts and their versions, the classes and their codes (0 Old-growth, 1 built, 2 mines, 3 oil and gas sites, 4 power sites, 5 dams and reservoirs, 6 roads, 7 railways, 8 power lines, 9 pipelines, 10 water works, 11 cropland, 12 tree loss, 13 water, 255 nodata), the built floor, the tree-cover threshold, and the corrections snapshots. It also has a table of the data year of each class in each year: cropland Y up to 2024, then 2024; built 2023; the Overture layers 2026; tree loss 2001 to Y.
4. **The build**, `sprout/pressure.py` with `sprout/test_pressure.py`. Each 10° block is one task step. It reads each input once through block-sized VRTs, as `tallies.py` does, and writes an 11-band uint8 COG (one band a year) to `sprouts/pressure/2015-2025/v1/blocks/<block>.tif`, then a VRT and STAC files. The same step tallies the block at 0.01° into one ledger column a year, `pressure-<year>-v1`: one band a class (14), in km², float32, under `tallies/pressure-<year>-v1/0.01/v1/`, with the block records and `tally.json` that `tallies.py` writes. The corrections are applied as the tallies apply them, and a correction with years counts only in those years.
5. **Samples on the laptop**: the three windows of task 03 (`kruger-south`, `selous-nyerere`, `niger-delta`). Check:
   - every year's classes sum to the datamask's valid area in each window, within the ledger tolerance (0.01 km² or 0.001%);
   - the class order, on pixels where layers overlap (a road through cropland is roads), and a mine, a site, a pipeline and a dam before and after their year;
   - each class against its own sprout: a class's area is never more than its layer's pixel area in that year;
   - the tallies against a full-resolution count of the sprout.

   Record the bytes each input reads per km², the time, the peak memory, and the COG and tally sizes.
6. **The expected cost**, in `sprout/README.md`: the datamask copy, the dams sprout v4, the build and tally (reads, machine-hours, writes, storage), the count of the 11 columns for the 50,989 boundaries (priced from a pilot's measured bytes read), and the database growth with zero rows left out. **Stop for approval.**
7. **After approval**: copy the datamask, build dams v4, and run a pilot build of five blocks into scratch. Check it against the laptop windows, then run the full build and tally on Batch. Then run a count pilot on the 941 South Africa places and check it. Then run the full count of the `pressure-<year>-v1` columns on the existing covers with `run.py`, writing only rows that are not 0. Record each job's id, output, status and cancel commands, and return.
8. **Stop before the load.** Report the rows, the expected table size, the database's disk and headroom, and the issues. Apply the app migration to the hosted database, and load, only after the user says go. The load sets the selections and refreshes nothing else.
9. **Records**: the build and its cost in `sprout/README.md`, the count and load in `stats/README.md` ("Dominant pressure"), and the rows in `docs/pipelines.md`.

### naturewatch-app

Branch `data/task-07-dominant-pressure` from `develop`.

10. **The migration**, `supabase/migrations/<timestamp>_dominant_pressure.sql`:
    - 11 `sprouts`, `pressure-2015-v1` … `pressure-2025-v1`, one a year, with title, period, `stac_href`, and their `sprout_sources` (every source of the inputs).
    - 14 `stats`, `dominant_<class>_area` in km² (`dominant_built_area` … `dominant_tree_loss_area`, `dominant_water_area`, `dominant_none_area`). Each description says what the class holds, its place in the order, and that a missing row for a counted place is 0.
    - A source row for the datamask if `sources` lacks one. It is Hansen's release, so it is probably the same source.
11. **Tests**: a local `supabase db reset`, `records_fixture.sql` with a check for the new stats and sprouts, the `supabase/tests` pytest, and `npx vitest run src/places src/catalog`.
12. **Docs**: `docs/database/design.md` §4.4 (zero rows left out of the dominant pressure, and what a missing row means), and the blueprint's §1 stats paragraph and its bucket rows (`sprouts/pressure/`, `tallies/pressure-*`, the datamask seed, `sprouts/dams/2026-10/v4/`). `docs/user/` waits for task 08.
13. **The parcel**: add temporal built and roads to Deferred, add task 09 for the design of the stats, and add to task 08 that a carried year has its own shading.

## Cost

Written in step 6 from the samples, for approval. Roughly: the build and tally read every input once, about 115–120 GB, for $2–3 of reads, and about 20 machine-hours. The count reads one uint8 sprout under the rims, not Hansen. Nothing billable runs before step 6 is approved.

## Do not

- Do not change the task 05 columns, their sprouts, the tallies or the corrections snapshots. The dams column stays on v3.
- Do not store zero rows, percents or a valid area for the dominant pressure.
- Do not count boundaries outside task 05's covers.
- Do not change the place profile. Task 08 does that.
- Do not make built or roads temporal.
- Do not add a GitHub workflow or a scheduled sweep.

## Done when

- Dams v4, the datamask seed, the dominant-pressure sprout and its 11 tally columns are in the bucket, and their checks passed.
- The migration is applied locally and on the hosted database, and its tests pass.
- `place_stats` holds the non-zero class rows for every counted boundary in 11 runs, with any issues in `stat_run_issues`. `stat_selections` names them.
- The costs, the bytes read and the database growth are in the READMEs, and the docs above are updated.

## How to work

Follow `CLAUDE.md` in each repo, with one pull request into `main` in naturewatch-analysis and one into `develop` here, each linking the other. Check `CPUS_ALL_REGIONS` and the external addresses before submitting. Measure the pilot's bytes read before any full run. Run the pytest folders separately.
