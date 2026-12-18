# Parcel: Crop Years

Puts every year of GLAD annual cropland on the map, 2015–2024, with the approved crop corrections applied. Builds on [Cropland 2024 global](../archive/parcels/cropland-2024-global.md), [Cropland tiles for Safari](../archive/parcels/cropland-safari-safe-tiles.md) and [Corrections](../archive/parcels/corrections.md).

*Defined 16 December 2026. It runs in parallel with [Dam Years](../archive/parcels/dam-years.md) and goes before [Stats Ledger](stats-ledger.md), so the first ledger run can count every crop year.*

## Goal

With Crops on, the timeline shows the cropland of the chosen year, from 2015 to 2024. Land that an approved correction says is not cropland stays clear in every year the correction covers. A newly approved correction reaches the map without rebuilding every tileset.

## Source

[GLAD annual cropland](https://glad.umd.edu/dataset/annual-croplands), Khan et al. 2026. On 16 December 2026 each year from 2015 to 2024 listed the same 223 tiles, 4.8–4.9 GiB a year. The map shows 2024 only.

## Corrections mask

- **What is applied:** approved `cropland` rows of `layer_corrections` whose `years` include the tile year. On 16 December 2026 that is 103 `remove` areas, all covering 2015–2024, about 2,240 km² if overlaps count twice. Submitted and rejected rows are ignored.
- **Where:** in the tile build, on the shard's local copy of the sprout, before any zoom is made. Inside a removed area, class 1 becomes class 0. A pixel is inside when its centre is inside. Nodata stays nodata.
- **The stored sprout is not changed.** Corrections are an overlay.
- **One frozen snapshot for all ten years**, in the private bucket, with ids, shapes, years and action only. Its checksum goes in the recipes and the archive metadata.
- **`add` is not built**, because no crop correction uses it. The build stops if an approved one appears.
- **2024 is rebuilt too.** Otherwise the corrected areas would be clear until 2023 and turn orange in 2024, like new farmland.

## Corrections updates

A year's tiles are built as 302 shards and then merged into one archive. A typical polygon touches one or two shards, so an update rebuilds only those:

1. Take a new snapshot and compare it with the last one. This also catches a withdrawn correction.
2. Rebuild the touched shards, in the years the correction covers.
3. Copy every other tile unchanged from the published archive.
4. Remake the 141 tiles of zooms 0–4 from the shard summaries (`save_root`), which are kept after the first build.
5. Publish the next version (v5, v6 and so on), change that one version in the catalog, and delete the old version. The path changes because browsers keep these files for a year.

Each shard's settings record only the corrections that touch it, so an untouched shard stays current.

| | Full rebuild | Update |
| --- | ---: | ---: |
| Shards, ten years, one polygon | 3,020 | about 10–20 |
| Cost | about $8–10 | about $0.15–0.30 |
| Time | over a day | about 1–2 hours |

The cost is mostly per update, not per polygon, so approve several corrections and update once. An update is started by hand. Its jobs run in `europe-west4`, beside the tiles bucket: from `europe-west1`, moving the archives both ways would add about $1.30.

Hiding the corrected areas in the browser is ruled out. Mapbox cannot cut a polygon out of a raster layer, so the false cropland would have to be painted over, and the basemap with it.

## Years

- **Method:** the 2024 one. Same grid, sprout layout and share tiles (512 px, zooms 0–11, 8 shades).
- **Sprouts:** `gs://nature-watch-bucket/sprouts/cropland/<year>/v2/`. 2024 exists and is reused.
- **Tiles:** `gs://nature-watch-tiles/cropland/<year>/v4/cropland.pmtiles`. Version 4 is version 3 plus corrections. One address pattern serves every year, and the app already fills `{year}` from the catalog's `query`.
- **Recipes:** one per year, `cropland-<year>-v4.yaml`. A test checks that they differ only in the year and the seed path.
- **Timeline:** it starts at 2015. The user chose this on 16 December 2026. Treeloss, Mines, Oil and gas, and Dams can show 2015 without new data. Fire cannot.

## Cost

Estimated on 16 December 2026 from the recorded 2024 runs, at list prices, with spot `e2-standard-2` at $0.03–0.04 an hour.

| | One-off |
| --- | ---: |
| Source download, nine years (Storage Transfer) | $0 |
| Sprout compute, nine years | $1.00–1.30 |
| Tile compute, disk and merge, ten years | $7.00–9.50 |
| Transfers, replication and operations | about $2.50 |
| **Total** | **about $11–13** |

- The ceiling for all runs is $20, which leaves room for retries. Each task still stops for its own approval.
- New storage is about $1.15 a month: sprouts about 22 GiB, and tiles about 29 GiB once the 2024 v3 archive is deleted.
- A year takes about 3 hours at 8 machines.

What keeps it low:

- **Seeds are deleted after the checks.** The sprout keeps every pixel and only renames 100 to 1. A manifest with each file's size and checksum stays beside the sprout. This saves about $1.10 a month. The user chose it on 16 December 2026.
- **A temporary bucket in `europe-west1`**, where the jobs run, holds the seeds, the shards and a working copy of the sprout. It deletes its contents after 14 days and is removed at the end. Our READMEs say that reading the EU bucket from `europe-west1` is free, but [Google's price page](https://cloud.google.com/storage/pricing) charges $0.02 per GiB, because a multi-region is not the same location as a region inside it. The bucket saves about $4–5. Task 02 checks this against the billing report for the task 01 run.
- **No separate seed check.** The sprout task already checks each tile's grid and values, and recounts after writing.
- **The mask and the years are built together**, so no new year is tiled twice.

## Beside Dam Years

- The two parcels use separate checkouts of both repos.
- They share the project's limit of 32 CPUs. Crop jobs use at most 8 `e2-standard-2` machines, and running jobs are listed before each submit.
- Tasks 01 and 02 touch only cropland files. Task 03 edits `layers.json`, so it starts after the open Dam Years branch has merged.

## Deferred

- **Fire 2015.** It needs its own export, so Fire is empty in 2015.
- **Crop stats per year on place profiles.** They belong to the Stats Ledger. Until then a place's crop figure does not include corrections.
- **`add` crop corrections.**
- **Starting an update automatically** when a correction is approved.
- **Corrections updates for other layers.** The design is the same, but each layer's build differs.
- **Cropland gained or lost between two years**, as a view of its own.
- **The first hosted corrections update.** On 18 December 2026 the approved crop corrections still matched the 16 December snapshot. Run the routine in `tiles/README.md` once crop corrections are approved after that date.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop` in naturewatch-app, or into `main` in naturewatch-analysis. Task files are written when a task starts.

- [x] [Task 01 — Corrections mask, and 2024 rebuilt with it](../archive/tasks/task-01-crop-corrections-mask.md) — naturewatch-analysis
  - *Goal:* Export the snapshot. Add the mask, the per-shard corrections record, the kept shard summaries and the 2024 v4 recipe, with tests. Try it on a small window around Gonarezhou. Write the cost, with the temporary bucket and its access grant, and stop for approval. Then build 2024 v4. Outside the corrected areas every tile from zoom 5 up equals v3, and inside them the removed cropland is gone. Record the cost.
- [x] [Task 02 — The nine new years, 2015–2023](../archive/tasks/task-02-crop-years-2015-2023.md) — naturewatch-analysis
  - *Goal:* Add the nine recipes and make the seed script year-aware. Check the task 01 run against the billing report, and correct the "no egress" statements in the READMEs if reading the EU bucket was charged. Update the estimate and stop for approval. Run 2015 from source to tiles, compare it with 2024 in a few known places, and go on to 2016–2023 only after the user has seen it. Compare total cropland across the ten years and look into any jump before publishing. Write the manifests, delete the seeds, scratch and temporary bucket, and record the cost.
- [x] [Task 03 — Crop years on the map, timeline from 2015](../archive/tasks/task-03-crop-years-on-the-map.md) — naturewatch-app
  - *Goal:* Point Crops at the v4 archives, years 2015–2024, with new About text. Start the timeline at 2015 and add 2015 to Treeloss, Mines, Oil and gas, and Dams. Update `docs/blueprint.md`, `docs/database/design.md` and `docs/user/`. Run the tests and a browser check that also measures what playing the years downloads. Ask before deleting the 2024 v3 archive, once no deployed app reads it.
- [x] [Task 04 — Corrections updates](../archive/tasks/task-04-crop-corrections-updates.md) — both repos
  - *Goal:* Add the update command. On a small local window, an update gives exactly the tiles of a full rebuild with the same corrections. Write the routine in `tiles/README.md`. No crop correction was approved after the task 01 snapshot, so the first hosted update is deferred.

## Done when

The timeline shows cropland for each year from 2015 to 2024, with the approved corrections applied in all of them. A newly approved correction reaches the map through an update that rebuilds only the shards it touches. Every billable run was approved first, and the costs are in the step READMEs in naturewatch-analysis. The tests pass. No production deploy.
