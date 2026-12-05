# Task 03 — Transport: PMTiles

Parcel: [Transport](../../parcels/transport.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-analysis. Start from `main`. Task 02 is merged (analysis #54, app #506).

## Goal

Build `gs://nature-watch-tiles/railways/2026-10/v1/railways.pmtiles` from the `railways` sprout as hand-started Batch jobs. Check it, publish it with the immutable cache header, and record what the run cost.

## Facts already stored

- The encoding is in `cookbook/recipes/railways-2026-10-v1.yaml`, approved on 4 December 2026:
  - 512 px palette PNG, zooms 0–11, a separate archive beside the roads one;
  - red = status × 16 + shade at every zoom, status the highest under the pixel, shade 1–8 in √(share / 0.1), and 8 at zoom 11.
- `railways/tiles.py` builds the archive for a window on the laptop. It already holds `open_render`, `reduce`, `encode` and the root save and load that `tiles/shards.py` needs. `railways/README.md` holds the task 01 window archives (Gauteng 169 tiles, 292,282 bytes; Trans-Gabon 45 tiles, 44,847 bytes) and the task 02 run record.
- The sprout is at `gs://nature-watch-bucket/sprouts/railways/2026-10/v1/`: 223 block COGs, 488 MB, 102.6 million rail cells, and `railways-2026-10.vrt`.
- `tiles/shards.py` runs any share layer as one shard per zoom 5 tile plus a merge job:
  - a record per shard, written last;
  - sample subtrees rebuilt from the sprout VRT;
  - `Cache-Control: public, max-age=31536000, immutable`;
  - a 206 Range check.

  `roads/tiles.py` and `energy/batch.py` use it for roads and power lines. `railways/batch.py` already builds its job specs with `shards.bootstrap` and `shards.job_spec`.
- Power lines, the nearest run, took 471 shards, 4.7 task-hours on spot `e2-standard-2` and a 4.8-minute merge, and stored 625 MB.
- The expected cost is in `cookbook/README.md` under `railways-2026-10-v1`: about $0.15–0.40 and 0.2–0.6 GB.
- The Batch container has no PyYAML. Jobs read JSON copies of the recipes. The project's 32-CPU Batch quota caps the machines running at once.

## Do this

1. **Shard layer.** A `ShardLayer` for railways in `railways/tiles.py`, from the recipe, with the metadata naming the status values, the release and the attribution. The shard plan is the zoom 5 tiles that meet a block with a COG. Where `roads/tiles.py` or `tiles/shards.py` hard-codes the roads name, the scratch path or the metadata, give it a parameter, keeping the roads and power-lines output the same.
2. **Jobs.** `railways/batch.py submit tiles` (`--pilot <shard>`, `--approved`) and `submit merge`, as `energy/batch.py` does. The shards go to the railways scratch prefix. The merge refuses to run if the archive already exists.
3. **Local check.** Build the Gauteng and Trans-Gabon windows through the shard code from the published block COGs. Tiles wholly inside a window should match the task 01 window archive. Explain any difference, such as a line crossing the window edge.
4. **Pilots.** Two shards: the zoom 5 tile holding Gauteng, and a dense one in central Europe within `50N_010E`. Record wall time, peak memory, tiles, bytes and the largest tile, and redo the global estimate.
5. **Stop for approval.** Show the pilot figures, the window check and the revised cost. Before the full jobs, check that no Batch job is running. Start the full jobs only after the user approves.
6. **Full runs.** Submit the shards, then the merge once every shard has a record. After each submit, record the job id, the output path, and the status and cancel commands in `railways/README.md`, and return without waiting.
7. **Check the published archive.**
   - A Range request answers 206, and a GET with `Origin: http://localhost:5173` returns `Access-Control-Allow-Origin`.
   - The metadata names the release, the status values and the attribution.
   - The merge's sample subtrees match the VRT.
   - Render Gauteng and the Trans-Gabon at zoom 4, 8 and 11 from the public URL with `railways/render.py`, over the roads archive.
8. **Records.** In `railways/README.md`: how to run the jobs, and the run record with tiles, bytes, the largest tile per zoom, task-hours, peak memory and the cost against the estimate. Update the railways row in `docs/pipelines.md`. Delete the shard and pilot scratch after the archive is checked. Tests in `railways/` cover the shard plan and the metadata, without network.

## Do not

- Do not change the encoding, zooms or shades in the recipe. If a check shows a need, stop and ask.
- Do not touch the app catalog. That is task 04.
- Do not register the sprout in `sprouts` or compute any place stat.
- Do not overwrite an existing object under `gs://nature-watch-tiles/`.
- Do not add a GitHub workflow that starts on push.

## Done when

- `gs://nature-watch-tiles/railways/2026-10/v1/railways.pmtiles` exists with the immutable cache header. It answers 206 with CORS, names its source and attribution, and passed the window and sample checks.
- `railways/README.md` holds the run record and cost, and `docs/pipelines.md` names the archive. No virtual machine is left running, and the scratch is deleted.
- `python -m pytest` passes in `cookbook`, `railways`, `roads`, `energy` and `tiles`, each run on its own.
- There is one pull request into `main` in naturewatch-analysis and one into `develop` here with this file. Each links the other. Claude merges neither.

## How to work

Read `../naturewatch-analysis/CLAUDE.md` first. Branch `data/task-03-transport-pmtiles` from `main` there, and use the analysis venv. Approving this file approves the two pilot shards, which are expected to cost under $0.02. Write the full-run cost and stop before the full jobs. Do this task only. Do not commit secrets. Do not add AI or tool attribution.
