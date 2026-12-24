# Task 03 — Stats sweep and tiles

Parcel: [Central African Units](../../parcels/central-african-units.md).

Repository: naturewatch-analysis, with billable Batch runs and a hosted load. Branch `data/task-03-stats-sweep-and-tiles` from `main` there, and one pull request into `main`. This file is on the branch of the same name in naturewatch-app, with its own pull request into `develop`. Task 02 merged in #570.

## Goal

- A sweep counts the eligible boundaries under the cap that the covers do not hold yet: the ledger's 21 columns, with covers, and the 11 dominant-pressure years. Each is priced from a pilot's measured reads, approved, and loaded.
- The protected-area tiles are rebuilt, so the map draws the new units and hides the three replaced records, unless Stats Ledger task 10 puts the pressure share in the tiles. In that case task 10's one rebuild draws them.

## Facts already stored

From the repos, the bucket's records and the hosted database (read-only), on 24 December 2026:

- **`stats/run.py`** (naturewatch-analysis) runs `select`, `submit`, `records`, `pilotcheck`, `check`, `collect` and `submit --load`, for `--columns ledger` (run `ledger-001`) or `--columns pressure` (run `pressure-001`). The run name is fixed at `-001`.
  - `select` reads every current, eligible boundary of a published place with a latest `vertex_count` at or under 100,000.
  - `collect` writes `covers/0.01/v1/covers.json` from the run's own groups only. It would drop the 50,989 boundaries already there.
  - `load` writes one `stat_runs` row a column, `place_stats` by `COPY`, the issues, and upserts the `stat_selections` (unchanged sprouts and method). The ledger load then calls `refresh_place_crops_percent()`.
- **The sweep selection**, by the rule above less `covers.json`: 148 boundaries.

  | Boundaries | Count | Area | Perimeter |
  |---|---|---|---|
  | `car-sdat-2026` units (6 of them new boundaries of WDPCA places) | 141 | 194,170 km² | 32,042 km |
  | `ssd-nuf-nord-ubangi` units | 6 | 15,381 km² | 4,179 km |
  | Transantarctic Mountains tundra, task 05's one issue (180° E edge, since fixed) | 1 | 19,347 km² | 36,091 km |

  The 40 other uncounted eligible boundaries (39 ecoregions and Gunung Leuser) are over the vertex cap, which is the Stats Ledger parcel's Deferred.
- **Measured costs of the full runs:**

  | Run | Reads | Reads per km of perimeter | Task time |
  |---|---|---|---|
  | `ledger-001` | 1,477 GiB | about 150 KB | 88,535 task-seconds, about 8.4 ms a km |
  | `pressure-001` | 180 GB | about 17 KB | 35,509 task-seconds, about 3.4 ms a km |

  A South Africa pilot underpriced the world's reads about twice, because its places share tiles.
- **Rough estimate, before the pilot.** About 72,300 km of perimeter:
  - Ledger: about 11 GB read ($0.22) and about 10 task-minutes.
  - Pressure: about 1.2 GB ($0.03) and about 4 task-minutes.
  - With start-up, pilots and checks, about $0.3–0.6. Twice that for safety, under $1.2.
- **Protected-area tiles:** `gs://nature-watch-tiles/places/protected-areas/v1/places.pmtiles`, built 19 December 2026 (Management Units task 07). The rollback copy `v1/places.previous.pmtiles` is the 12 November build. A rebuild is `places/protected_areas.py submit --replace`, about 26 minutes, about $0.04, after deleting the rollback copy (approval needed). Each feature carries `cropland_percent` from the stats at the build, so the rebuild comes after the ledger load. The recognition and ecoregion archives do not change.
- **Hosted list:** 39,579 conservation areas, of which 37,449 are management units, after task 02.

## Decided by the user

On 24 December 2026:

- The sweep counts both the ledger columns and the dominant-pressure years.
- The tile rebuild depends on [Stats Ledger](../../parcels/stats-ledger.md) task 10, the pressure filter, which is being planned in parallel. If task 10 puts a pressure value in the protected-area tiles, this task does not rebuild them: task 10's one rebuild draws the new units. If task 10 filters the map by ids, or keeps the value out of the tiles, this task rebuilds them.

## Do this

1. **Code** in `stats/run.py`:
   - `--sweep` on every command: run `<columns>-002` (`ledger-002`, `pressure-002`).
   - `select --sweep` reads `covers.json` from the bucket and leaves out the boundaries it holds. `select --sweep --pilot` keeps the sweep boundaries of source `ssd-nuf-nord-ubangi`, the six Nord-Ubangi units.
   - The pressure sweep reads the ledger sweep's `boundaries.json`, so both count the same boundaries.
   - A sweep plan has one group for every 2,000 km of perimeter, at most 8.
   - The check of a sweep takes 20 direct counts and the rim pass of the 5 largest, as a pilot's check does.
   - `collect --sweep` merges the sweep's boundaries into `covers.json`, keeping every entry already there. Tests for the selection, the plan and the merge.
2. **Pilot:** the six Nord-Ubangi units, `--columns ledger` then `--columns pressure`, each with its check, on the shapes of task 05 and task 07. Expected a few cents. Then `pilotcheck` for each, and `records` for the bytes read.
3. **Price** the full sweep from the pilot's measured bytes and task-seconds, scaled by perimeter, with the scaling sum written out. **Stop for approval.**
4. **Full sweep**, after approval: ledger count, its check and `check`, and `collect --sweep`; pressure count, its check and `check`. Each job has a `maxRunDuration` of about twice the pilot's task time. Record the job ids, status and cancel commands in `stats/README.md`.
5. **Load**, after the go-ahead: `submit --sweep --load` for each column set. Then:
   - check that the 148 boundaries have their rows: 87 ledger rows each, and pressure rows that sum to the same area every year
   - check that `place_crops_percent` holds the new units
   - make one warm-up list call
   - if task 10's materialized pressure row exists by then, the pressure load refreshes it, as the ledger load refreshes `place_crops_percent`
6. **Tiles**, only if task 10 does not put a pressure value in the tiles (see Decided by the user). Check task 10's task file or its merged state first, and record which case applied. After approval: delete the 12 November rollback copy `v1/places.previous.pmtiles`, then `places/protected_areas.py submit --replace`. Check the feature count against the published conservation areas, and that the three replaced places are gone. Record it in `places/README.md`.
7. **Record** in the step READMEs the measured bytes read, machine-hours and cost beside the approved estimate, and the bytes stored. In naturewatch-app, add the sweep to the stats sentence of `docs/blueprint.md` §1.

## Do not

- Do not count the boundaries over the vertex cap.
- Do not change the selections, the method or the sprouts.
- Do not rebuild the recognition or ecoregion archives.
- Do not deploy the app.

## Done when

- The 148 boundaries have ledger and pressure rows on hosted, from runs `ledger-002` and `pressure-002`, and the checks agree.
- `covers.json` holds 51,137 boundaries.
- The protected-area tiles draw the new units and leave out Abumonbazi, André Félix and Avakaba, or task 10 is recorded as the task that rebuilds them.
- The costs are in the step READMEs, beside the approved estimates.
- The tests pass. The task is ticked in the parcel and archived on the app branch.

## How to work

- Run `pytest stats/test_run.py` on the analysis `.venv`.
- Read the pilot's bytes from the group records (`bytes_read`) and from the bucket's `sent_bytes_count` in Cloud Monitoring.
- If a run heads past 1.5 times the approved cost, cancel it and ask.
