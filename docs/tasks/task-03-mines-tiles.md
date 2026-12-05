# Task 03 — Mines: tiles

Parcel: [Mines](../parcels/mines.md). Shared design: [Threat Layers](../parcels/threat-layers.md#shared-design).

Repository: naturewatch-analysis. Start from `main`. Task 02 is merged (analysis #57, app #512).

## Goal

Build `gs://nature-watch-tiles/mines/2026-10/v1/mines.pmtiles` from the Mines seed as a hand-started Batch job. Check it, publish it with the immutable cache header, and record what the run cost.

## Facts already stored

- The tile settings are in `cookbook/recipes/mines-2026-10-v1.yaml` and `mines/tiles.py`, approved on 5 December 2026:
  - one archive with the layer `mines`, zooms 2–13;
  - every footprint is a dot to zoom 7, then its polygon. Both carry `source`, `kind` and `since`, and from zoom 10 the polygon also carries name, operator, resource and area;
  - Tippecanoe runs with `--drop-densest-as-needed --extend-zooms-if-still-dropping --detect-shared-borders --simplification=4`.
- `mines/tiles.py` builds the archive for a window from the window features. `mines/README.md` holds the task 01 window archives (Mpumalanga 966,825 bytes for 2,043 footprints, Katanga 346,682 bytes for 740) and the task 02 run record.
- The seed is at `gs://nature-watch-bucket/seeds/mines/2026-10/v1/`: 430,343 rows in 297 blocks, 270,871,867 bytes. A row belongs to the block that holds its bbox centre, and its `since` was already set from the whole Xu file. A tile feature needs no neighbour block.
- `water/batch.py run_tiles` is the pattern. It is one task on the image `europe-west1-docker.pkg.dev/nature-watch-387210/places/places-tippecanoe:2.79.0` on spot `e2-standard-8`. It writes the GeoJSON features block by block and runs Tippecanoe once. Then it checks the zooms, uploads with `Cache-Control: public, max-age=31536000, immutable`, runs a 206 Range check and writes a JSON record. The store helpers are in `tiles/global_cropland.py`.
- The expected cost is in `cookbook/README.md` under `mines-2026-10-v1`: about $0.10 and 0.15–0.3 GB.
- The Batch container has no PyYAML, so jobs read JSON copies of the recipes. The project's 32-CPU Batch quota caps the machines running at once.

## Do this

1. **Features by block.** In `mines/tiles.py`, write the tile features of a seed block, the same three features per row as the window build. Each row is written once, from its own block.
2. **Tiles job.** Add `mines/batch.py submit tiles`, one task on the places Tippecanoe image on spot `e2-standard-8`. It fetches the seed blocks, writes the features block by block, and runs Tippecanoe with `mines/tiles.py`'s flags. It then checks that the archive holds zooms 2–13, uploads it with the cache header, runs the Range check, and writes a JSON record. Reuse `water/batch.py run_tiles` and the store helpers rather than copying them. Where a helper is too Water-specific, give it a parameter and keep the Water and Energy output the same. Do not overwrite an existing archive.
3. **Pilot.** `submit tiles --pilot 20S_020E,30S_020E` writes one archive of those two blocks to the scratch prefix. Record wall time, peak memory, features, bytes per zoom and the largest tile, and redo the global estimate.
4. **Window check.** Compare the features inside the Katanga window, at zooms 13 and 10, with the task 01 window archive. The pilot's tiles hold features from outside the window, so compare the features, not the tile bytes. Render the pilot at zoom 8 and 13 with `mines/render.py`, once with `--year 2000`.
5. **Preview.** Serve a local map of a downloaded archive, with placeholder colours, a year selector and a click card. Give `water/preview.py` or `energy/preview.py` a parameter rather than copying it. Open the pilot in it over Katanga and Mpumalanga so the user can look at it.
6. **Stop for approval.** Show the pilot figures, the window check, the preview and the revised cost. Start the full job only after the user approves.
7. **Full run.** Before the submit, check that no other Batch job holds the 32-CPU quota. Submit the tiles job. Record the job id, the output path, and the status and cancel commands in `mines/README.md`, then return without waiting.
8. **Check the published archive.**
   - A Range request answers 206, and a GET with `Origin: http://localhost:5173` returns `Access-Control-Allow-Origin`.
   - The metadata names the three sources' attribution and the `mines` layer.
   - In the Katanga and Mpumalanga windows, the features at zoom 13 match the task 01 window archives. The 7 Mpumalanga cells that task 02 dated may show as a changed `since`.
   - Report the largest tile per zoom, and any zoom where Tippecanoe dropped features. If Tippecanoe extended past zoom 13, stop and ask.

   Open the published archive in the preview over both windows and a European quarry region. The map colours are chosen in task 04.
9. **Records.** Write in `mines/README.md` how to run the job, and the run record with features, bytes, the largest tile per zoom, task-hours, peak memory and the cost against the estimate. Update the Mines rows in `docs/pipelines.md`. Delete the pilot and job scratch after the archive is checked. Tests in `mines/` cover the block features (each row once, the three zoom ranges, the card only from zoom 10), the tiles plan and the metadata, without network.

## Do not

- Do not change the zooms, layer, card or Tippecanoe flags in the recipe or `mines/tiles.py`. If a check shows a need, stop and ask.
- Do not touch the app catalog. That is task 04.
- Do not register the sprout in `sprouts` or compute any place stat.
- Do not overwrite an existing object under `gs://nature-watch-tiles/`.
- Do not build or push a new image. If the places image cannot run the job, stop and ask.
- Do not add a GitHub workflow that starts on push.

## Done when

- `gs://nature-watch-tiles/mines/2026-10/v1/mines.pmtiles` exists with the immutable cache header. It answers 206 with CORS, names its sources, and passed the Katanga and Mpumalanga checks.
- `mines/README.md` holds the run record and cost, and `docs/pipelines.md` names the archive. No virtual machine is left running, and the scratch is deleted.
- `python -m pytest` passes in `cookbook`, `mines`, `water` and `energy`, each run on its own.
- There is one pull request into `main` in naturewatch-analysis and one into `develop` here with this file. Each links the other. Claude merges neither.

## How to work

Read `../naturewatch-analysis/CLAUDE.md` first. Branch `data/task-03-mines-tiles` from `main` there, and use the analysis venv. Approving this file approves the two-block pilot, which is expected to cost under $0.02. Write the full-run cost and stop before the full job. Do this task only. Do not commit secrets. Do not add AI or tool attribution.
