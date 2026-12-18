# Task 02 — The nine new years, 2015–2023

Parcel: [Crop Years](../../parcels/crop-years.md).

Repository: naturewatch-analysis. naturewatch-app holds only this file and the parcel. Task 01 has merged.

## Goal

The cropland sprout and the corrected tiles exist for every year from 2015 to 2023, made the same way as 2024 v4. The app does not read them until task 03.

## Facts already stored

- **Source.** On 16 December 2026 the GLAD index of each year from 2015 to 2024 listed the same 223 file names, and they are the names in the 2024 recipe.
- **Recipe.** `cookbook/recipes/cropland-2024-v4.yaml`. Its snapshot holds 103 corrections, all covering 2015–2024, which touch 12 of the 302 shards.
- **Seed script.** `seed/cropland.py transfer` has the 2024 job name, description and URL list path written into it. It grants the transfer agent access to `nature-watch-bucket` only.
- **Sprout script.** `sprout/cropland.py` takes its paths and job name from the recipe. `submit` runs 20 machines at once, above this parcel's limit of 8. Each task stops on a wrong grid or an unknown value, recounts after writing, and stores the counts in a record beside the tile. `collect` writes the VRT and STAC files.
- **Tile script.** `tiles/global_cropland.py` takes `--scratch` and `--sources`. It runs 8 machines at once.
- **Temporary bucket.** `gs://nature-watch-scratch-west1`, empty. It deletes objects after 14 days and has no soft delete.
- **2024 runs.** Sprout: 2.4 hours of task time, 2.42 GiB. Tiles v4: 17.5 machine-hours, a 551 s merge, 3.22 GiB, about $0.80–1.00.

## Do this

1. **Recipes.** Add `cropland-2015-v4.yaml` to `cropland-2023-v4.yaml`. They use the 2024 snapshot and its SHA-256. The seed path is `gs://nature-watch-scratch-west1/seeds/cropland/glad/<year>/v1/`, with a comment that the seed is deleted after the sprout and where its manifest is. A test checks that the ten v4 recipes differ only in the year and the seed path.
2. **Seed script.** Take the job name, description, URL list path and granted bucket from the recipe. Add `manifest`, which writes each file's name, size and checksum to `sprouts/cropland/<year>/v2/seed-manifest.json`. It stops unless all 223 files are there.
3. **Parallel limit.** Add `--parallelism` to both `submit` commands, at most 8. The sprout's default becomes 8.
4. **Year comparison** (`sprout/compare_years.py`). Read the stored records of all the years given. Print each year's cropland pixels, and the change from year to year for the whole world and for each 10° tile. Flag a change above 5% for the world, or above 20% in a tile with at least 10 million cropland pixels. These are pixel counts, not areas: exact km² per year belongs to the Stats Ledger.
5. **Tests**, without network, for steps 1–4. The 2024 recipes keep building as before.
6. **Billing check.** Compare the bill for 16 December 2026 with the task 01 estimate. If reading the EU bucket from `europe-west1` was charged, correct the "no egress" statements in `seed/`, `sprout/` and `tiles/README.md`. The project has no billing export, so the user reads the report in the console. It can lag a day. It does not hold up the other steps.
7. **Stop for approval of the cost.**
8. **2015, from source to tiles:** transfer, manifest, sprout, collect, copy the sprout to the temporary bucket, shards, merge. Compare its pixel counts with 2024 before the merge.
9. **Show 2015 beside 2024, and stop.** Render the same views of both years at zooms 8 and 11: Gonarezhou (corrected areas), Mato Grosso (expansion), the Saudi pivots near Al Jawf, Iowa (stable) and southern Ukraine. Include the count comparison.
10. **2016–2023, after the user has seen 2015:**
    - Transfer all eight years. Write the manifests.
    - Submit eight sprout jobs, one machine each. Then collect.
    - Compare all ten years. Look into every flagged change before any tiles are built, and show the user any that has no clear cause.
    - Submit eight shard jobs, one machine each, then the merges, two at a time.
11. **Clean up.** Delete each year's seed once its 223 sprout records and its manifest are stored. At the end, check that the temporary bucket holds nothing still needed, then delete it, its access grants and the finished transfer jobs.
12. **Records.** Job ids with their status and cancel commands when submitted. Then bytes, wall time, peak memory, counts and cost, in the step READMEs. Update the cropland rows in `docs/pipelines.md`.

Eight jobs of one machine cost the same as one job of eight machines, and all eight years need one submit for each stage instead of eight.

2015 is published at its final address by its merge, before the ten-year comparison. Nothing reads that address until task 03. If the comparison finds a fault in 2015, its archive is deleted and rebuilt.

## Stop for approval

**First stop, after steps 1–5:** the tests and the final cost. Approval covers the 2015 run, and the 2016–2023 run once the second stop is passed.

| Nine years | |
| --- | ---: |
| Source download (Storage Transfer) | $0 |
| Sprouts, spot `e2-standard-2` | $1.00–1.30 |
| Tiles, about 158 machine-hours of spot `e2-standard-2` with disk, and nine merges | $5.60–7.40 |
| Transfers and replication, about 8 GiB a year at $0.02 | about $1.45 |
| Temporary storage, about 95 GiB for a few days | about $0.30 |
| **Total** | **about $8.50–10.50**, ceiling $14 |

New storage is about $1.15 a month, as in the parcel.

**Second stop, after step 9:** the 2015 renders and counts, and what 2015 cost.

Stop again if the cost heads above the ceiling. Before each submit, list the running Batch jobs, because the project has 32 CPUs in all. Pass `--project=nature-watch-387210` to every `gcloud` command.

## Do not

- Do not change the app, its catalog or `docs/user/`; that is task 03.
- Do not take a new corrections snapshot. Corrections approved since task 01 are task 04.
- Do not change or delete any 2024 seed, sprout or tiles.
- Do not delete a seed before its manifest and all its sprout records are stored.
- Do not add a GitHub workflow that starts on push.

## Done when

- `gs://nature-watch-tiles/cropland/<year>/v4/cropland.pmtiles` answers a range request with 206 for each year from 2015 to 2023, and each merge passed its check against the sprout.
- Each year has 223 sprout records, its VRT and STAC files, its seed manifest, and the shard records and root tiles that updates need.
- The ten-year comparison is recorded, with a cause for every flagged change.
- The seeds and the temporary bucket are deleted, and no job is left running.
- The billing check is recorded.
- The tests pass, and the runs and their cost are recorded.

## How to work

Follow `CLAUDE.md` and the task skill in naturewatch-analysis, on branch `data/task-02-crop-years-2015-2023` from `main`, with one pull request into `main`. This file and the parcel go in a pull request into `develop` here. Each links the other. Submit a job, record it and return; do not wait for it in the chat.
