# Task 01 — Corrections mask, and 2024 rebuilt with it

Parcel: [Crop Years](../parcels/crop-years.md).

Repository: naturewatch-analysis. naturewatch-app holds only this file and the parcel. Nothing has to merge first. It runs beside Dam Years task 04.

## Goal

The cropland tile build applies the approved crop corrections. `gs://nature-watch-tiles/cropland/2024/v4/cropland.pmtiles` is published: version 3 with the corrected areas cleared. What a later corrections update needs (task 04) is stored with it. The app stays on v3 until task 03.

## Facts already stored

- **Corrections.** `public.layer_corrections`: `layer_id`, `geom` (MultiPolygon, WGS 84), `years`, `action`, `value`, `review_status`. On 16 December 2026 `cropland` had 56 approved and 2 rejected rows, all `remove`. The approved rows cover 2015–2024 and lie in southern Africa, East Africa, Ethiopia, the Senegal delta and northern India. Only admins and the owner can read the table. `places/protected_areas.py` shows how scripts here connect with `DATABASE_URL`.
- **The tile build** is `tiles/global_cropland.py`: 302 shards at zoom 5 (`run_shard`), then `run_merge`.
  - A shard copies the sprout COGs it needs to its own disk and builds a VRT over them. Every tile is rendered from that VRT.
  - `config_of` gives one settings digest for the whole run. A shard whose record has that digest is skipped.
  - `save_root` writes each shard's unquantised zoom 5 tile, which the merge uses for zooms 0–4. It is stored uncompressed, about 2 MB a shard. A merge without `--keep-scratch` deletes it with the shards.
  - `verify_against_sprout` rebuilds 12 sample subtrees straight from the sprout.
  - `scratch_prefix` is fixed to `nature-watch-bucket`, and the year-long cache header is set only for a path that contains `/v3/`.
- **The 2024 sprout** is `gs://nature-watch-bucket/sprouts/cropland/2024/v2/`: 223 COGs, 2.42 GiB. Classes are 1 cropland, 0 not cropland, 255 nodata. The 302 shards read 8.9 GiB of it in all, because neighbours share source tiles.
- **The v3 run** (`tiles/README.md`): 17.2 task-hours at 8 spot `e2-standard-2`, 2 h 18 min, a 318 s merge, 3.22 GiB, 1,275,734 tiles.

## Do this

1. **Snapshot** (`tiles/corrections.py snapshot`). Read the approved rows of one layer with `DATABASE_URL`, read-only. Write GeoJSON with `id`, `years`, `action` and the shape, sorted by `id`, so the same rows always give the same file. Leave out notes, photos and people. Store it at `gs://nature-watch-bucket/corrections/cropland/<date>/corrections.geojson`.
2. **Recipe** `cookbook/recipes/cropland-2024-v4.yaml`: v3 with the v4 tiles path and a `corrections` block that holds the snapshot's path and SHA-256. The build stops if the file does not match.
3. **Mask.** In `run_shard`, after the COGs are copied, take the corrections for the recipe's year that touch the shard. Inside them, class 1 becomes 0 where the pixel centre is inside. Nodata stays nodata. The stored sprout is never written. An approved `add` or `reclassify` stops the build with a message.
4. **Check through the mask.** `verify_against_sprout` applies the same mask, and at least two of its samples lie on corrected areas.
5. **Ready for updates.**
   - Each shard's digest covers only the corrections that touch it, so a new polygon elsewhere leaves the shard current.
   - The merge keeps the shard records and the zoom 5 summaries, compressed, at `gs://nature-watch-bucket/tiles/cropland/2024/v4/`. Report their size. The shard archives are still deleted.
   - The update command itself is task 04.
6. **Storage.** Make the scratch prefix a setting, for the temporary bucket. Set the year-long cache header for v4 too.
7. **Comparison** (`tiles/compare_versions.py`). Compare two archives tile by tile. From zoom 5 up, a tile that touches no correction must be identical, and the same tile ids must be present. At zooms 0–4, report the differences.
8. **Local sample, free.** Build the Gonarezhou window from one or two sprout tiles with the mask and without it. Compare them, and render both at zooms 8, 10 and 12.
9. **Tests** in `tiles/` and `cookbook/`, without network: inside, outside, a pixel on the edge, nodata, a year the correction does not cover, a row that is not approved, `add` refused, a wrong checksum, a shard digest that ignores a distant polygon, and v3 recipes building as before.
10. **After approval:** create the temporary bucket, run one shard as a pilot, run all shards, then merge. Publish only if the comparison passes. Record each job id, its status command and its cancel command in `tiles/README.md`, and return while a job runs.
11. **Records.** In `tiles/README.md`: bytes, wall time, peak memory, the comparison and the cost. Update the cropland rows in `docs/pipelines.md`. Compare the bill with the estimate, and correct the "no egress" statements if Google charged for reading the EU bucket. Billing data can lag a day, and the user may have to read the report in the console.

## Stop for approval

Stop once, after steps 1–9. Show the local sample's renders and comparison, the number of corrections and shards touched, and the final cost.

Expected cost, about $1.20 with a ceiling of $2.50:

| | |
| --- | ---: |
| Shards, about 20 machine-hours of spot `e2-standard-2`, with disk | $0.70–0.95 |
| Merge, one spot `e2-standard-4` for under 15 minutes | $0.02 |
| Transfers: one copy of the sprout into the temporary bucket, and publishing 3.2 GiB | about $0.15 |
| Storage of v4 until v3 is deleted in task 03 | about $0.07 a month |

Approval then covers:
- uploading the snapshot to the private bucket;
- a temporary bucket `nature-watch-scratch-west1` in `europe-west1`, private, with deletion after 14 days and no soft delete;
- the pilot, the shard job at 8 machines at most, and the merge that publishes v4.

Before each submit, list the running Batch jobs, because Dam Years shares the 32 CPU limit. Pass `--project=nature-watch-387210` to every `gcloud` command.

## Do not

- Do not change the app, its catalog or `docs/user/`; that is task 03.
- Do not write to `layer_corrections`, or change or delete the sprout, v2 or v3.
- Do not build other years, the `add` action or the update command.
- Do not put correction notes or names in the snapshot, the repo or the public archive.
- Do not add a GitHub workflow that starts on push.

## Done when

- `cropland/2024/v4/cropland.pmtiles` is public and answers a range request with 206.
- From zoom 5 up, every tile that touches no correction equals v3. No cropland is left inside the corrected areas at zoom 11, apart from cells that cross an edge.
- The shard records and summaries are stored, and the shard archives are deleted.
- The tests pass, the run and its cost are recorded, and no job is left running.

## How to work

Follow `CLAUDE.md` and the task skill in naturewatch-analysis, on branch `feat/task-01-crop-corrections-mask` from `main`, with one pull request into `main`. This file and the parcel go in a pull request into `develop` here. Each links the other. The temporary bucket stays for task 02, which removes it.
