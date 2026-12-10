# Task 03 — Oil and gas: tiles

Parcel: [Oil and Gas](../../parcels/oil-and-gas.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-analysis. Start from `main`. Task 02 is merged (analysis #60, app #517).

## Goal

Build `gs://nature-watch-tiles/oil-gas/2026-10/v1/oil-gas.pmtiles` from the two Oil and gas seeds as a hand-started Batch job. Check it, publish it with the immutable cache header, and record what the run cost.

## Facts already stored

- The tile settings are in the `tiles` block of `cookbook/recipes/pipelines-2026-10-v1.yaml` and in `oil_gas/tiles.py`. They were approved on 9 December 2026:
  - one archive, zooms 2–13, with the layers `pipelines`, `sites` and `wells`;
  - wells from zoom 9, and the card from zoom 10;
  - each layer has its own Tippecanoe run, flags and `max_tile_bytes` share, and tile-join puts them together with the sources' attribution.
- `oil_gas/tiles.py` builds a window archive from the task 01 window features. `oil_gas/README.md` holds the window archives: Niger Delta 684,360 bytes, Permian 21,865,640 bytes, with the largest tile 267,225 bytes at zoom 9. `oil_gas/preview.py` serves a local map of the archives in one placeholder colour, with a year selector and a card. `oil_gas/render.py sample` renders an archive.
- The seeds are at `gs://nature-watch-bucket/seeds/pipelines/2026-10/v1/` (757,806 rows in 237 blocks, 288,376,586 bytes) and `gs://nature-watch-bucket/seeds/oil-gas-sites/2026-10/v1/` (4,751,315 rows in 236 blocks, 158,784,040 bytes, 4,537,369 of them wells). A seed block holds the parts of the lines that lie in it, and the sites in it, so a block needs no neighbours. The run record is in `oil_gas/README.md`. The seeds and the sprouts stay as they are.
- `mines/batch.py run_tiles` is the pattern. It runs one task on the image `europe-west1-docker.pkg.dev/nature-watch-387210/places/places-tippecanoe:2.79.0` on spot `e2-standard-8`. It fetches the seed blocks, writes GeoJSON features, and runs Tippecanoe. `roads/batch.py publish_vector` then checks the zooms, refuses to overwrite, uploads with `Cache-Control: public, max-age=31536000, immutable` and runs the 206 Range check. The store helpers are in `tiles/global_cropland.py`. No Batch job has run tile-join yet.
- The expected cost is in `cookbook/README.md` under `pipelines-2026-10-v1 and oil-gas-sites-2026-10-v1`: about $0.10, and 0.4–1.0 GB stored.
- The Batch container has no PyYAML, so jobs read JSON copies of the recipes. The project's 32-CPU Batch quota caps the machines running at once.

## Do this

1. **Features by block.** Split `oil_gas/tiles.py` so that a window and a seed block write their features with the same code, each layer to its own GeoJSON file.
2. **Tiles job.** Add `oil_gas/batch.py submit tiles`. It is one task on the places Tippecanoe image on spot `e2-standard-8`. The task fetches the seed blocks and writes each layer's features block by block. It runs the three Tippecanoe runs and the tile-join with `oil_gas/tiles.py`'s flags. Then it publishes with `publish_vector` and writes a JSON record. Reuse the Mines and roads helpers rather than copying them. Where a helper is too specific, give it a parameter and keep the other layers' output the same. Do not overwrite an existing archive. If the image has no tile-join, stop and ask.
3. **Pilot.** Run `submit tiles --pilot 00N_000E,30N_110W,50N_120W,30N_100W`, the task 02 pilot blocks. It writes one archive to the scratch prefix. Record the following and redo the global estimate:
   - wall time and peak memory;
   - features per layer;
   - bytes per zoom and the largest tile per zoom, per layer;
   - any zoom where Tippecanoe dropped features.
4. **Sprout check.** In the Niger Delta and Permian windows, rasterise the pilot's zoom 13 features on the sprout grid and compare them with the sprout VRTs:
   - `pipelines`: the marked cells and each cell's `since` should match the sprout. Each cell's `source` should be one of the cell's `sources` bits.
   - `sites` and `wells`: each kind's count should match the seed rows in the window, and each marked cell's `kind` and `since` should match the sprout.

   Explain any difference, such as cells along a simplified line. Render the pilot at zoom 8 and 13 with `oil_gas/render.py`, once with `--year 2000`.
5. **Preview.** Open the pilot in `oil_gas/preview.py` over both windows and Alberta, so the user can look at it.
6. **Stop for approval.** Show the pilot figures, the window check, the preview and the revised cost. Start the full job only after the user approves.
7. **Full run.** Before the submit, check that no other Batch job holds the 32-CPU quota. Submit the tiles job. Record the job id, the output path, and the status and cancel commands in `oil_gas/README.md`, then return without waiting.
8. **Check the published archive.**
   - A Range request answers 206, and a GET with `Origin: http://localhost:5173` returns `Access-Control-Allow-Origin`.
   - The metadata names the three sources' attribution and the `pipelines`, `sites` and `wells` layers.
   - In the Niger Delta and Permian windows, the zoom 13 features match the sprouts as in step 4.
   - Report the largest tile per zoom, and any zoom where Tippecanoe dropped features. If Tippecanoe extended past zoom 13, stop and ask.

   Open the published archive in the preview over both windows, Alberta and the North Sea. The map colours are chosen in task 04.
9. **Records.** Write in `oil_gas/README.md` how to run the job. Add the run record: features per layer, bytes, the largest tile per zoom, task-hours, peak memory, and the cost against the estimate. Update the Oil and gas rows in `docs/pipelines.md`. Delete the pilot and job scratch after the archive is checked. Tests in `oil_gas/` cover the following, without network:
   - the features of a block and of a window from the same rows are the same;
   - wells only from zoom 9, and the card only from zoom 10;
   - the tiles plan, the tile-join arguments and the metadata.

## Do not

- Do not change the zooms, layers, attributes, card, `max_tile_bytes` or Tippecanoe flags in the recipe or `oil_gas/tiles.py`. If a check shows a need, stop and ask.
- Do not change the seeds or the sprouts.
- Do not touch the app catalog. That is task 04.
- Do not register the sprouts in `sprouts` or compute any place stat.
- Do not overwrite an existing object under `gs://nature-watch-tiles/`.
- Do not build or push a new image. If the places image cannot run the job, stop and ask.
- Do not add a GitHub workflow that starts on push.

## Done when

- `gs://nature-watch-tiles/oil-gas/2026-10/v1/oil-gas.pmtiles` exists with the immutable cache header. It answers 206 with CORS, names its sources and layers, and passed the Niger Delta and Permian sprout checks.
- `oil_gas/README.md` holds the run record and cost, and `docs/pipelines.md` names the archive. No virtual machine is left running, and the scratch is deleted.
- `python -m pytest` passes in `cookbook`, `oil_gas`, `mines`, `water` and `energy`, each run on its own.
- There is one pull request into `main` in naturewatch-analysis and one into `develop` here with this file. Each links the other. Claude merges neither.

## How to work

Read `../naturewatch-analysis/CLAUDE.md` first. Branch `data/task-03-oil-and-gas-tiles` from `main` there, and use the analysis venv. Approving this file approves the four-block pilot, expected to cost under $0.03. Write the full-run cost and stop before the full job. Do this task only. Do not commit secrets. Do not add AI or tool attribution.
