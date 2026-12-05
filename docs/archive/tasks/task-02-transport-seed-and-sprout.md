# Task 02 — Transport: seed and sprout

Parcel: [Transport](../../parcels/transport.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-analysis. Start from `main`. Task 01 is merged.

## Goal

Write the global rail seed and the `railways` sprout, with its VRT and static STAC files, as hand-started Batch jobs. Check the pilot against the task 01 sample before the full run, check the two task 01 windows against the global outputs, and record what each run cost.

## Facts already stored

- `cookbook/recipes/railways-2026-10-v1.yaml` holds the release, the classes and flags kept, the grid, the seed and sprout paths, the band and the compression. `railways/rules.py` reads it: `kept` picks the rows and `pieces` splits a segment into its parts by status, dropping tunnel parts.
- `railways/seed.py` and `railways/sprout.py` build the seed and sprout for a window on the laptop. `railways/README.md` holds the task 01 figures: 7,851 seed rows in Gauteng and 78 on the Trans-Gabon, with the sprout cells by status.
- `roads/batch.py` and `roads/blocks.py` are the pattern, and `energy/batch.py` and `water/batch.py` already reuse them: 10° blocks, at most 20 tasks of similar weight, a JSON record per block written last so a rerun skips finished blocks, `--pilot <block>` and `--approved`, a sprout block burned from its own seed and its eight neighbours', and `collect` for the VRT and STAC files.
- `data/railways/count.json` counts rail rows per block from task 01: 256 blocks with rail. The densest is `50N_010E`, with up to 158,000 kept rows. The Gauteng window lies inside `30S_020E`.
- The expected cost is in `cookbook/README.md` under `railways-2026-10-v1`: about $0.10–0.30 for the seed and $0.10–0.20 for the sprout, about 0.5 GB of seed and 0.5–0.8 GB of sprout.
- On 4 December 2026 no Batch job was running in `europe-west1`. The project allows 32 CPUs across all regions.

## Do this

1. **Reuse.** `railways/batch.py` with `submit seed|sprout`, `collect` and `records`, built on the helpers in `roads/batch.py` and `roads/blocks.py`, as `energy/batch.py` is. Where a roads function is too roads-specific, give it a parameter, keeping the roads output the same.
2. **Seed job.** For each block, read the Overture row groups whose bbox meets it, keep the rows `rules.kept` keeps whose bbox centre is in it, and write `<block>.parquet` with the recipe's columns and a JSON record under the seed path. The record counts rows by class and by status flag. Spot `e2-standard-4` in `europe-west1`, as Energy.
3. **Sprout job.** For each block, burn `railways` from the seed of that block and its eight neighbours with the task 01 rules: all-touched, the parts from `rules.pieces`, the highest status winning in a cell. Write `<block>.tif` only when a cell is marked, and a record for every block.
4. **Collect.** A VRT with no nodata, so a missing block reads 0, and the static STAC files from the recipe.
5. **Pilot.** Seed and sprout for `30S_020E`, which holds the Gauteng window, and `50N_010E`, the densest block, as pilot jobs. Record wall time, peak memory and bytes. Cut the Gauteng window from the pilot sprout and compare it with the task 01 sprout cell by cell, explaining any difference. Redo the global estimate from the pilots.
6. **Stop for approval.** Show the pilot figures, the window check and the revised cost. Before the full jobs, check again that no Water job is running. Start the full jobs only after the user approves.
7. **Full runs.** Submit the seed job, then the sprout job once every seed block has a record. After each submit, record the job id, the output path, and the status and cancel commands in `railways/README.md`, and return without waiting for the job.
8. **Check.** When both jobs have finished, cut the Gauteng and Trans-Gabon windows from the VRT and compare the cells by status with task 01. Lines that cross a window edge may add cells along it, because task 01 read only the window.
9. **Records.** In `railways/README.md`: how to run the jobs, and the run record with bytes stored, task-hours, peak memory, and the cost against the estimate. Update the railways sentence in `docs/pipelines.md`. Tests in `railways/` cover the block plan and the neighbour filter without network.

## Do not

- Do not start the tiles. That is task 03.
- Do not register the sprout in `sprouts` or compute any place stat.
- Do not read Overture outside the jobs.
- Do not add a GitHub workflow that starts on push.
- Do not change the classes, flags, status values or burn in the recipe. If the check shows a need, stop and ask.

## Done when

- The seed is at `gs://nature-watch-bucket/seeds/railways/overture/2026-10-21.0/`, one GeoParquet file and one record per block.
- The sprout is at `gs://nature-watch-bucket/sprouts/railways/2026-10/v1/`, with its COGs, VRT and STAC files.
- The two windows match task 01, or the difference is explained.
- `railways/README.md` holds the run record and cost, and `docs/pipelines.md` names the published objects.
- `python -m pytest cookbook railways`, `roads` and `energy` pass, each folder group in its own run.
- One pull request into `main` in naturewatch-analysis, and one into `develop` here with this file. Each links the other. Claude merges neither.

## How to work

Read `../naturewatch-analysis/CLAUDE.md` first. Branch `data/task-02-transport-seed-and-sprout` from `main` there. Approving this file approves the two pilot jobs, expected under $0.05 together. Write the full-run cost and stop before the full jobs. Do this task only. Do not commit secrets. Do not add AI or tool attribution.
