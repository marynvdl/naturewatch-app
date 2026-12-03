# Task 03 — Water: PMTiles

Parcel: [Water](../../parcels/water.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-analysis. Start from `main`. Task 02 is merged (analysis #49, app #495).

## Goal

Build `gs://nature-watch-tiles/water/2026-10/v1/water.pmtiles` from the water seeds as a hand-started Batch job. Check it, publish it with the immutable cache header, and record what the run cost.

## Facts already stored

- The tile settings are in the two recipes and `water/tiles.py`, approved on 2 December 2026:
  - one archive with the layers `dams`, `reservoirs` and `works`, zooms 2–13;
  - dams are dots to zoom 9, Global Dam Watch from zoom 2 and OpenStreetMap from zoom 7, then shapes with the card;
  - reservoirs show at every zoom, works from zoom 6, and both get the card from zoom 10;
  - Tippecanoe runs with `-r1 --drop-densest-as-needed`.
- `water/tiles.py` builds the archive for a window from the window features. `water/README.md` holds the task 01 window archives (Orange 437,909 bytes, Laos 813,376 bytes) and the task 02 run record.
- Task 02 wrote these seeds:
  - the water seed, at `gs://nature-watch-bucket/seeds/water/overture/2026-10-21.0/`: 2,102,557 rows in 295 blocks, 1.08 GB;
  - the Global Dam Watch seed, at `gs://nature-watch-bucket/seeds/dams/gdw/1.0/`.

  Dams, weirs and pipelines come from the Energy seed, at `gs://nature-watch-bucket/seeds/infrastructure/overture/2026-10-21.0/`. A seed row belongs to the block that holds its bbox centre.
- `water/batch.py` runs the seed and sprout jobs. `water/sprout.py block_sources` already reads a block with its neighbours and tests each OpenStreetMap reservoir against every Global Dam Watch reservoir it meets.
- The power-sites archive is the pattern: one task on the image `europe-west1-docker.pkg.dev/nature-watch-387210/places/places-tippecanoe:2.79.0` (GDAL 3.11.4, Tippecanoe 2.79.0) on spot `e2-standard-8`. It writes the GeoJSON features block by block, runs Tippecanoe once, checks the zooms, uploads with `Cache-Control: public, max-age=31536000, immutable`, and runs a 206 Range check. It is in `energy/batch.py run_sites`, with the store helpers in `tiles/global_cropland.py`.
- The expected cost is in `cookbook/README.md` under the water recipes: about $0.10–0.30, 1.5–4 GB. Task 02 kept 3% of `base/water`, not the 10–34% assumed, so the archive is likely at the low end.
- The Batch container has no PyYAML, so jobs read JSON copies of the recipes. The project's 32-CPU Batch quota caps the machines running at once.

## Do this

1. **Features by block.** For each block with water seed rows, Energy water or utility rows, or a Global Dam Watch feature, write the tile features of the rows whose home is that block:
   - Write OpenStreetMap rows from their seed block, and a Global Dam Watch dam or reservoir from the block that holds its bbox centre.
   - Read the block's eight neighbours, as the sprouts do, so a dam near a block edge still finds the OpenStreetMap name of the dam across it. A reservoir is tested against every Global Dam Watch reservoir it meets.
   - Each feature is written once, with the card and the dam match of `rules.dams_query` and `works_query`, and the features of `water/tiles.py`.
2. **Tiles job.** Use `water/batch.py submit tiles`, one task on the places Tippecanoe image on spot `e2-standard-8`. It fetches the seeds and the Global Dam Watch seed, writes the GeoJSON features block by block, and runs Tippecanoe with `water/tiles.py`'s flags. It then checks that the archive holds zooms 2–13, uploads it with the cache header, runs the Range check, and writes a JSON record. Reuse `energy/batch.py run_sites` and its store helpers rather than copying them. Give a helper a parameter where it is too Energy-specific, keeping the Energy output the same. Do not overwrite an existing archive.
3. **Pilot.** `submit tiles --pilot 10N_100E,30S_030E` writes one archive of those two blocks to the scratch prefix. The first holds the Laos window. The second holds Kruger National Park, which the user asked to see on 3 December 2026. Record wall time, peak memory, features, bytes per zoom and the largest tile, and redo the global estimate.
4. **Window check.** Compare the features inside the Laos window, at zooms 13 and 10, with the task 01 window archive. The pilot's tiles hold features from outside the window, so compare the features, not the tile bytes. Render the pilot at zoom 8 and 13 with `water/render.py`.
5. **Preview.** `water/preview.py` serves a local map of a downloaded archive, as `energy/preview.py` does, with placeholder blues and a click card. Open the pilot in it over Laos and Kruger so the user can look at it.
6. **Stop for approval.** Show the pilot figures, the window check, the preview and the revised cost. Start the full job only after the user approves.
7. **Full run.** Submit the tiles job. Record the job id, the output path, and the status and cancel commands in `water/README.md`, then return without waiting.
8. **Check the published archive.**
   - A Range request answers 206, and a GET with `Origin: http://localhost:5173` returns `Access-Control-Allow-Origin`.
   - The metadata names both sources' attribution and the three layers.
   - In the Orange window, the features at zoom 13 match the task 01 window archive.
   - Report the largest tile per zoom, and any zoom where Tippecanoe dropped features.

   Open the published archive in `water/preview.py` over Orange, Laos and Kruger. The map colours are chosen in task 04.
9. **Records.** Write in `water/README.md` how to run the job, and the run record with features, bytes, the largest tile per zoom, task-hours, peak memory and the cost against the estimate. Update the water rows in `docs/pipelines.md`. Delete the pilot and job scratch after the archive is checked. Tests in `water/` cover the feature home rule (each feature once, the dam name across a block edge), the tiles plan and the metadata, without network.

## Do not

- Do not change the zooms, layers, card or Tippecanoe flags in the recipes or `water/tiles.py`. If a check shows a need, stop and ask.
- Do not touch the app catalog. That is task 04.
- Do not register the sprouts in `sprouts` or compute any place stat.
- Do not overwrite an existing object under `gs://nature-watch-tiles/`.
- Do not build or push a new image. If the places image cannot run the job, stop and ask.
- Do not add a GitHub workflow that starts on push.

## Done when

- `gs://nature-watch-tiles/water/2026-10/v1/water.pmtiles` exists with the immutable cache header. It answers 206 with CORS, names its sources, and passed the Laos and Orange checks.
- `water/README.md` holds the run record and cost, and `docs/pipelines.md` names the archive. No virtual machine is left running, and the scratch is deleted.
- `python -m pytest` passes in `cookbook`, `water` and `energy`, each run on its own.
- There is one pull request into `main` in naturewatch-analysis and one into `develop` here with this file. Each links the other. Claude merges neither.

## How to work

Read `../naturewatch-analysis/CLAUDE.md` first. Branch `data/task-03-water-pmtiles` from `main` there, and use the analysis venv. Approving this file approves the two-block pilot, which is expected to cost under $0.05. Write the full-run cost and stop before the full job. Do this task only. Do not commit secrets. Do not add AI or tool attribution.
