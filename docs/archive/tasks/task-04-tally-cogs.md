# Task 04 — Tally COGs

Parcel: [Stats Ledger](../../parcels/stats-ledger.md).

Repository: naturewatch-analysis. naturewatch-app holds this file, the parcel and the blueprint's bucket row.

## Goal

Every column of the ledger has its tally COGs in `gs://nature-watch-bucket/tallies/`, at 0.01° in float32, written on Batch from the sprouts with the code task 03 checked. The cropland and mines columns apply their approved corrections. A pilot of five blocks matched the laptop windows before the full run. The run cost is recorded, and Buildings sprout v1 is deleted.

## Facts already stored

- **The ledger code** is `stats/ledger.py` (task 03). `all_columns()` gives the 21 columns and 87 bands from the recipes. `tally()` sums each band in float64 and `write_tally()` writes a COG (DEFLATE, predictor, 512 px blocks, no overviews). Today its `Reader` reads local copies only. Cropland is tallied with the snapshot `corrections/cropland/2026-12-16/corrections.geojson` from the `-v4` recipes, clearing cropland where a pixel centre is inside a `remove` correction.
- **The cell** is 0.01° (40 × 40 sprout pixels) in float32, approved on 19 December 2026. The laptop window tallies at 0.01° are in `data/ledger-sample/` and matched a direct count within 7.3e-10 km².
- **The approved cost** (`stats/README.md`, "Expected global cost"): read about 112 GB of sprouts ($2.08), about 13 machine-hours ($0.64), write 8–17 GB ($0.16–0.32), storage $0.19–0.38 a month. About $3 in all, within $4, and 1–2 hours of wall time.
- **The sprouts** are one COG per 10° block, named by the south-west corner, behind a VRT. The threat sprouts have 223–367 blocks each, Buildings v2 363. Hansen tiles are named by their north-west corner, and a missing `lossyear` tile reads as 0.
- **Batch** helpers are in `sprout/buildings.py` (`bootstrap`, `batch_job`, records, `fetch_records`), as `sprout/buildings_v2.py` uses them: spot `n2-standard-2`, 16 at a time within the 32 CPU quota, a JSON record per block so a rerun skips finished blocks.
- **Mine corrections.** `layer_corrections` holds four approved `mines` corrections. Each carries kind `mine`:
  - `93dcaa50` and `39ea08b6`: `remove`, 2000–2025, near Kruger (0.029 and 0.016 km²). The first lies inside the `kruger-south` window.
  - `861bc6f4`: `add`, 2016–2025, a sand mine at 35.26° E, 15.01° S (0.198 km²).
  - `f4bc91a5`: `add`, 2026, a mine at 24.41° E, 8.12° N (59.1 km²). It was added on 19 December 2026 from `mine-impact.kml`, inserted approved by the database owner. It lies only in the East Sudanian savanna ecoregion.
  
  The mines tiles do not apply corrections. `tiles/corrections.py` `snapshot` writes any layer's approved corrections, and its `load` accepts `remove` only. The mines sprout has no kind, and the ledger's mines band `any` has no year.
- **Buildings sprout v1** is `sprouts/buildings/2023/v1/`, 8,298,520,056 bytes. The tiles and sprout v2 are already built from it, and nothing that runs reads it after this task. `cookbook/recipes/buildings-2023-v2.yaml` names it as its source, and `buildings/cut_test.py` still reads its VRT.

## Choices made with the user (19 December 2026)

- **Path:** `gs://nature-watch-bucket/tallies/<column>/0.01/v1/`, for example `tallies/cropland-2024-v2/0.01/v1/`. Covers will sit under `covers/` in task 05.
- **Buildings v1** is deleted in this task, after the full run and its check pass.
- **Mine corrections** are applied to the mines tally, from a snapshot taken in this task. The new 2026 mine carries the year 2026 only, so the map shows it on no year until the layer gains 2026.

## Do this

### naturewatch-analysis

1. **The job**, in `stats/tallies.py` with tests in `stats/test_tallies.py`, using `stats/ledger.py`'s columns, `tally` and `write_tally` (not copies) and the Batch helpers of `sprout/buildings.py`:
   - The blocks: every 10° block where any column has a source COG. A Batch task takes a group of blocks and tallies every column for each block, in strips, reading the sprouts through their VRTs and Hansen through a VRT of the tiles present.
   - For each block and column, one COG `<block>.tif` under `tallies/<column>/0.01/v1/blocks/`, its bands named, then a record `<block>.json` with the band totals in km² (float64), the bytes, the seconds and the peak memory. A block whose bands are all 0 writes only the record. A rerun skips a finished block.
   - `collect` writes `<column>.vrt` (an absent block reads as 0) and `tally.json` in each column folder: the column id, its sprout id and path, each band and what it sums, the cell size, float32, the corrections snapshot for cropland and mines, the code commit and the blocks.
   - **Mine corrections**: the mines column reads the snapshot that the mines recipe names. Every correction applies, whatever its years, because band `any` has no year. A pixel whose centre is inside an `add` counts as a mine, and one inside a `remove` does not. Where both meet, `remove` wins. The kind is not read.
   - `submit` prints the plan and its cost and submits only with `--approved`. A pilot writes to the scratch prefix.
2. **The mine snapshot.** Run `tiles/corrections.py snapshot --layer mines` and write it to `gs://nature-watch-bucket/corrections/mines/2026-12-19/corrections.geojson`. Name it, with its SHA-256, in a `corrections` block of `cookbook/recipes/mines-2026-10-v1.yaml`. Say there that the ledger applies it and the tiles do not yet.
3. **Tests**, without network: block naming and the Hansen tile names across a block, the all-zero block, the record and skip, and `tally.json` against the recipes. For mines: an `add` and a `remove` with any years, and `remove` winning where they overlap.
4. **Pilot on Batch**: every column, in five blocks:
   - `E030S30` (Kruger, with both removals);
   - `E030S20` (Tanzania and the sand mine) and `E030S10` (Tanzania, across 10° S);
   - `E000N00` (Niger Delta);
   - `E020N00` (the 2026 mine).
   
   Approving this file approves the pilot, expected under $0.25.
5. **Pilot check**: first, tally the laptop windows' mines column again with the snapshot. Then every 0.01° cell of the three windows read from the pilot COGs matches the laptop window tallies within the ledger tolerance (0.01 km², or 0.001%). Every cell wholly inside the 2026 mine has band `any` equal to its full cell area. Each pilot block's record totals equal the sum of its COG's cells within the same tolerance. Scale the pilot's seconds and bytes to the full run.
6. **Full run.** If the pilot's scaled cost is within the approved $4, submit the full run. Otherwise stop and ask. Record the job id, output, status and cancel commands, then return. When it finishes, run `collect`, then a `check` that reads the window cells through each column's VRT against the laptop tallies. Delete the pilot objects in scratch.
7. **Records**: in a "Tally COGs" section of `stats/README.md`, the pilot numbers, the run's blocks, bytes, wall time, peak memory and actual cost, and how to run it. Update the Stats row of `docs/pipelines.md`.
8. **Buildings v1**: after the check passes, delete `gs://nature-watch-bucket/sprouts/buildings/2023/v1/`. Mark it deleted, with the date, in `sprout/README.md`, `docs/pipelines.md` and the v1 recipe. Keep the v2 recipe's `from` as its history. Point `buildings/cut_test.py` at the v2 VRT.

### naturewatch-app

9. **`docs/blueprint.md`**, the `nature-watch-bucket` row: add `tallies/<column>/0.01/v1/`, and drop Buildings sprout v1.
10. **The parcel**: link the task 04 line to this file. Remove the Deferred line on deleting Buildings v1. Add to Deferred: re-tallying the cells a new cropland or mines corrections snapshot touches; and applying the mine corrections to the mines tiles. Add mines to the Design's corrections line.

## Cost

The pilot is 5 of about 300 blocks: about 1.2 machine-hours and 7.5 GB of reads, under $0.25. The mine snapshot is a few kB. The full run is the approved estimate, about $3 within $4, plus $0.19–0.38 a month of storage. Deleting Buildings v1 saves about $0.19 a month. Approving this file approves the pilot, and the full run if the pilot keeps it within $4.

## Do not

- Do not write to the hosted database or register stats, sprouts or the method. Task 05 does that. The mine correction was inserted on 19 December 2026, before this file was approved.
- Do not write covers, the reverse index or `place_stats`.
- Do not change a sprout, the seeds, the cropland corrections snapshot, or the mines tiles.
- Do not run the tally on the laptop beyond the tests and the pilot check.
- Do not add a GitHub workflow.

## Done when

- Each of the 21 columns has its blocks, records, `<column>.vrt` and `tally.json` under `tallies/<column>/0.01/v1/`, and `check` passes.
- The mine snapshot is written and named in the mines recipe, and the mines tally applies it.
- The pilot check passed, and the pilot numbers and the run's actual cost are in `stats/README.md`.
- Buildings sprout v1 is deleted and marked so.
- The tests pass in `stats/`, `sprout/`, `buildings/` and `cookbook/`, each folder run on its own.
- The blueprint lists the tallies, and the parcel's Deferred section is updated.

## How to work

Follow `CLAUDE.md` in each repo. In naturewatch-analysis, branch `data/task-04-tally-cogs` from `main`, with one pull request into `main`. Here, branch `data/task-04-tally-cogs` from `develop`, with one pull request into `develop`. Each links the other. Check `CPUS_ALL_REGIONS` before submitting.
