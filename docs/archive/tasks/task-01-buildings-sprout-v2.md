# Task 01 — Buildings sprout v2

Parcel: [Stats Ledger](../../parcels/stats-ledger.md).

Repository: naturewatch-analysis. naturewatch-app holds this file, the parcel and one blueprint line.

## Goal

Sprout `buildings-2023-v2` is sprout v1 with Google's speckle rule applied: floor 0.012, and seed 0.15 within 72 cells (2 km), on Google cells only. The Stats Ledger, the tiles, and the pressure sandbox then read one cleaned layer. On the pilot windows, v2 is v1 cleaned by the same code the tiles use, and tiles rebuilt from v2 without the rule are the published tiles, byte for byte. The full run waits for approval of its cost, worked out from the pilot.

## Facts already stored

- **Sprout v1** (`sprout/README.md`, "buildings 2023"): `gs://nature-watch-bucket/sprouts/buildings/2023/v1/`, 363 two-band COGs (`share` uint8 ÷ 250, nodata 255; `source` 0 none, 1 Google, 2 TEMPO) in 10° blocks named by their south-west corner, 488 block records, and `buildings-2023.vrt` over the global grid (0.00025°, origin 180° W, 90° N). It totals 8,299,032,932 bytes. Google has 1,398,072,834 cells above 0. TEMPO already passed its own seed rule in v1.
- **The rule** is `speckle_rule` in `buildings/tiles.py`, recorded under "Google speckle, resumed" in `buildings/README.md` and as `tiles.google_speckle` in `cookbook/recipes/buildings-2023-v1.yaml`. A Google cell below 0.012 × 250 becomes 0. A Google cell becomes 0 unless a Google cell within 72 cells, in a square, reaches 0.15 × 250. The seed is measured on v1's values, before the floor. Cells outside the array that was read are not seeds.
- **The tiles** `gs://nature-watch-tiles/buildings/2023/v1/buildings.pmtiles` were built from v1, with the rule applied to each top-zoom read plus a 72-cell margin. The windows from task 04 (`kongoussi-window`, `bria-window`, `kocho-window`, `edge-window` in `buildings/boxes.yaml`) and their cut files with the rule applied (`cleaned_path`) are in `data/buildings/tiles/` on the laptop.
- **Sprout v1's run**: 41.5 machine-hours of spot `e2-standard-2`, about $1.25–1.65 plus $0.11 of disk. Blocks took 124–558 s, most of it spent warping TEMPO, which v2 does not need. The peak was 2.9 GB.
- **Quota**: 32 CPUs across all regions (`CPUS_ALL_REGIONS`, checked 18 December 2026, none in use). That is at most 16 two-CPU machines at a time.

## Do this

### naturewatch-analysis

1. **Recipe** `cookbook/recipes/buildings-2023-v2.yaml`: the same sources and seeds as v1. Its `sprout` block names `buildings-2023-v2` at `gs://nature-watch-bucket/sprouts/buildings/2023/v2/`, built from sprout v1, with the speckle settings moved from `tiles.google_speckle` to `sprout.google_speckle`. Its `tiles` block names the existing v1 archive and says the archive was built from v1 with the same rule, so nothing is rebuilt. The v1 recipe stays as it is.
2. **Script**, as a v2 mode of `sprout/buildings.py` or a small module beside it, using the same plan, records, job, collect and check code. One output block for each v1 block that has a COG, 363 in all:
   - Read the block's two bands from the v1 VRT, in strips with 72 more cells on every side, so a seed in the next block counts.
   - Apply `speckle_rule` (imported, not copied). TEMPO cells and `source` are unchanged. A Google cell set to 0 keeps source 1.
   - Write the COG with v1's options (DEFLATE 6, no predictor, 512 px blocks, no overviews, nodata 255), then a record with v1's counts plus the Google cells the floor and the seed each set to 0, the seconds and the peak memory. A rerun skips a finished block. Blocks without a v1 COG write only the record.
   - `collect` writes `buildings-2023.vrt` and the STAC files for v2. `check` reads the comparison boxes through the v2 VRT.
3. **Laptop window check**, before anything runs on Batch: build the four task 04 windows from the v1 VRT with the v2 code. Each must equal its `cleaned_path` cut, cell for cell. Then render the windows' top-zoom tiles from the v2 cut with the rule turned off. Every tile that lies wholly inside a window must match the published archive's tile byte for byte, read with range requests. Record the numbers in `sprout/README.md`.
4. **Pilot on Batch**: three blocks, `W010N10` (Kongoussi), `E020N00` (Bria and Kocho) and `E000N20` (Google's edge beside TEMPO), into the scratch prefix. Check each pilot block against the laptop windows that fall inside it, and the cells within 72 of each block edge against a read of the v1 VRT. Approving this file approves the pilot, expected under $0.05.
5. **Cost** of the full run, from the pilot's seconds a block: blocks, machine, parallelism within the 32 CPU quota, wall time, compute, disk, reads of v1 from the `EU` bucket at $0.02 a GiB, the write and replication charge, and storage a month. Write it in `sprout/README.md`, and **stop for approval**.
6. **After approval**: the full run, with the job id, output, status and cancel commands recorded, then `collect` and `check`. Record the bytes, time, peak memory, cost, and Google's built km² before and after in `sprout/README.md`. Delete the pilot objects in scratch. Point `buildings/README.md`'s sentence "The sprout keeps the speckle" at v2. Update the Buildings rows of `docs/pipelines.md` where they describe the sprout.
7. **Tests**, without network: the strip margin across a block edge (a seed in the next block keeps a cell, and a cell 73 away is not kept), TEMPO and nodata cells unchanged, source kept, and the v2 recipe against the v1 recipe (only the sprout id, path and speckle fields differ).

### naturewatch-app

8. **`docs/blueprint.md`**, the `nature-watch-bucket` row: add the Buildings sprouts `sprouts/buildings/2023/v1/` and `v2/`, which the row does not list yet.
9. **The parcel**: under Deferred, delete sprout v1 once the ledger's tally COGs (task 04) read v2. The user chose to keep it until then.

## Cost

The laptop check reads the four windows' cuts, which are already local, plus a few MB of tile ranges from the archive. That is under $0.01. The Batch pilot is three blocks on spot `e2-standard-2`, under $0.05. Approving this file approves both.

As a rough guide, without a TEMPO warp a block should take well under v1's 124–558 s. That puts the full run near $0.5–1.5, plus about $0.3 to read and write about 8 GB. The pilot gives the figure to approve.

## Do not

- Do not start the full run before its cost is approved.
- Do not rebuild or republish the tiles, or change `layers.json` or `docs/user/`.
- Do not delete or change sprout v1, the seeds, or the published archive.
- Do not change the rule's settings. They were approved on 19 November 2026.
- Do not add a GitHub workflow.

## Done when

- `gs://nature-watch-bucket/sprouts/buildings/2023/v2/` holds 363 COGs, 488 records, the VRT and the STAC files, and `check` passes.
- The window check and the pilot check passed, with their numbers in `sprout/README.md`, along with the approved cost and the run's actual cost.
- The tests pass in `sprout/`, `buildings/` and `cookbook/`, each folder run on its own.
- The blueprint lists both Buildings sprouts, and the parcel's Deferred section holds the deletion of v1.

## How to work

Follow `CLAUDE.md` in each repo. In naturewatch-analysis, branch `data/task-01-buildings-sprout-v2` from `main`, with one pull request into `main`. Here, branch `data/task-01-buildings-sprout-v2` from `develop`, with one pull request into `develop`. Each links the other. Check `CPUS_ALL_REGIONS` before submitting.
