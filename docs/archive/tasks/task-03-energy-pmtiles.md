# Task 03 — Energy: PMTiles

Parcel: [Energy](../../parcels/energy.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-analysis. Start from `main`. Task 02 is merged.

## Goal

Build the two Energy archives as hand-started Batch jobs, check them, and publish them with the immutable cache header:

- `gs://nature-watch-tiles/energy/2026-10/v1/power-lines.pmtiles`, raster, from the `power-lines` sprout;
- `gs://nature-watch-tiles/energy/2026-10/v1/power-sites.pmtiles`, vector, from the kept sites in the seed.

Record what each run cost.

## Facts already stored

- The tile encodings are in the two recipes:
  - `power-lines` uses the roads encoding on a one-band sprout: 512 px palette PNG, zooms 0–11, 8 shades in √(share / 0.1) below zoom 11, and red = voltage class × 4 at zoom 11.
  - `power-sites` is one Tippecanoe layer `sites`, zooms 2–14. Each site is a point to zoom 9 and its shape from zoom 10. Crowded points merge, keeping `point_count` and summing `area_m2`, `area_<g>` and `n_<g>`. The card is in the recipe.
- `energy/tiles.py` builds both archives for a window on the laptop. `energy/README.md` holds the task 01 window archives and the task 02 run records.
- The sprouts are at `gs://nature-watch-bucket/sprouts/power-lines/2026-10/v1/` (266 block COGs and `power-lines-2026-10.vrt`) and `.../power-sites/2026-10/v1/`. The seed is at `gs://nature-watch-bucket/seeds/infrastructure/overture/2026-10-21.0/`: 392 blocks, 11.6 GB. A site row belongs to the block that holds its bbox centre, so each site is read once.
- `roads/batch.py` and `roads/tiles.py` already run the roads archive as one shard per zoom 5 tile plus a merge job:
  - a record per shard, written last;
  - sample subtrees rebuilt from the sprout VRT, byte for byte;
  - `Cache-Control: public, max-age=31536000, immutable`;
  - a 206 Range check.
- The image `europe-west1-docker.pkg.dev/nature-watch-387210/places/places-tippecanoe:2.79.0` is GDAL 3.11.4 with Tippecanoe 2.79.0. The places jobs run on it on spot `e2-standard-8`.
- The expected cost is in `cookbook/README.md` under the energy recipes:
  - power-lines tiles, about $0.25–0.60 and 0.5–1.5 GB;
  - power-sites tiles, about $0.05–0.20 and 0.5–2.5 GB.

  Task 02 found 388 million line cells and about 1.09 million site features burned, the first counted once per block that reads them.
- The Batch container has no PyYAML. Jobs read JSON copies of the recipes. The project's 32-CPU Batch quota caps the machines running at once.

## Do this

1. **Wind heat.** The user chose on 28 November 2026 that a wind farm outline keeps its card and its true `area_m2`, and gives the heatmap nothing but the 1 ha floor. For an `outline_only` plant, `energy/tiles.py` writes `area_<g>` as 0 and `n_<g>` as 1. Its turbine points carry the heat. Add this to the recipe's tiles comment and to the tests.

   After the sites pilot, the user chose on 28 and 30 November 2026 to change the clustering:
   - each site's weight is stored as `w_<g>` and summed by merged points;
   - every point is kept at every zoom (`-r1`), and points merge only within 2 px;
   - points to zoom 9 carry only `group` and `w_<g>`;
   - the client draws them as dots, since the heatmap popped on zoom-in.
2. **Power-lines job.** Run the roads shard and merge flow on the `power-lines` recipe, through `energy/batch.py` (`submit tiles`, `--pilot <shard>`, `submit merge`). Where `roads/batch.py` or `roads/tiles.py` hard-codes the roads name, the scratch path or the `level` and `surface` metadata, give it a parameter, keeping the roads output the same. The archive metadata names the voltage classes, the release and the attribution.
3. **Power-sites job.** One Batch task on the Tippecanoe image:
   - copy the seed blocks with power rows;
   - write the kept sites of every block with `sites_query` (wind outlines included);
   - write the GeoJSON features as `energy/tiles.py` does;
   - run Tippecanoe with the recipe's flags;
   - check the archive, then upload it with the cache header.

   A `--pilot <block>` run writes one block's archive to the scratch prefix.
4. **Local check.** Build the Karoo and Gironde windows through the shard code from the published block COGs. Tiles wholly inside a window should match the task 01 power-lines archive, apart from the 27 edge-tie cells found in task 02. For power sites, the pilot's features inside the Gironde window should match the window archive's.
5. **Pilots.** One dense power-lines shard (the zoom 5 tile holding Gironde) and the power-sites pilot for `40N_000E`. Record wall time, peak memory, tiles, bytes and the largest tile, and redo the global estimate.
6. **Stop for approval.** Show the pilot figures and the revised cost. Start the full jobs only after the user approves.
7. **Full runs.** Submit the power-lines shards, then the merge once every shard has a record, and the power-sites job. After each submit, record the job id, the output path, and the status and cancel commands in `energy/README.md`, and return without waiting.
8. **Check the published archives.**
   - A Range request answers 206, and a GET with `Origin: http://localhost:5173` returns `Access-Control-Allow-Origin`.
   - The metadata names the release and the attribution.
   - In `energy/preview.py`, pointed at the public URLs, look at the Karoo, Gironde and the North Sea in Chrome and Safari. Check the dots to zoom 9, the shapes and the card from zoom 10, and a wind farm.
9. **Records.** In `energy/README.md`: how to run the jobs, and the run record with tiles, features, bytes, the largest tile per zoom, task-hours, peak memory and the cost against the estimate. Update the energy rows in `docs/pipelines.md`. Delete the shard and pilot scratch after the archives are checked. Tests in `energy/` cover the wind heat, the sites plan and the metadata, without network.

## Do not

- Do not change the encodings, zooms, clustering or card in the recipes, apart from step 1. If a check shows a need, stop and ask.
- Do not touch the app catalog. That is task 04.
- Do not register the sprouts in `sprouts` or compute any place stat.
- Do not overwrite an existing object under `gs://nature-watch-tiles/`.
- Do not build or push a new image. If the places image cannot run the sites job, stop and ask.
- Do not add a GitHub workflow that starts on push.

## Done when

- Both archives are under `gs://nature-watch-tiles/energy/2026-10/v1/`. Each has the immutable cache header, answers 206 with CORS, and passed the sample and window checks.
- They draw without artefacts in Chrome and Safari, and wind shows by its turbines.
- `energy/README.md` holds the run records and costs, and `docs/pipelines.md` names the archives. No virtual machine is left running, and the scratch is deleted.
- `python -m pytest cookbook energy roads tiles` passes.
- One pull request into `main` in naturewatch-analysis, and one into `develop` here with this file. Each links the other. Claude merges neither.

## How to work

Read `../naturewatch-analysis/CLAUDE.md` first. Branch `data/task-03-energy-pmtiles` from `main` there. Approving this file approves the two pilots, expected under $0.10 together. Write the full-run cost and stop before the full jobs. Do this task only. Do not commit secrets. Do not add AI or tool attribution.
