# Task 02 — Mines: seed and sprout

Parcel: [Mines](../../parcels/mines.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-analysis. Start from `main`. Task 01 is merged (analysis #56, app #511).

## Goal

Write the Mines seed and the `mines` sprout, with a VRT and static STAC files, as hand-started Batch jobs. Check the two task 01 windows against the global outputs, and record what each run cost.

## Facts already stored

- `cookbook/recipes/mines-2026-10-v1.yaml` holds the sources, the OpenStreetMap groups, the year rule, the grid, the seed and sprout paths, the bands and the compression. `mines/rules.py` reads it. `mines/sprout.py` holds the seed row query (`features_query`) and the burn (`burn_features`) for a window.
- `mines/README.md` holds the task 01 figures for each window: seed rows by source and kind, marked and dated cells, and COG bytes.
- The expected cost is in `cookbook/README.md` under `mines-2026-10-v1`: about $0.08–0.15 for the seed, $0.25–0.50 for the sprout, 0.2–0.3 GB of seed and 1.2–1.8 GB of sprout. The `base/land_use` footers give 56,446,032 rows in 32 files, 18.9 GB.
- `water/batch.py` is the pattern, built on `roads/batch.py`, `roads/blocks.py` and `energy/batch.py`: 10° blocks named from the south-west corner, a row stored in the block that holds the centre of its `bbox`, task groups of similar weight, a JSON record written last for each block so a rerun skips finished blocks, `--pilot <block>` and `--approved`, a sprout block burned from its own seed and its eight neighbours', and `collect` for the VRT and STAC files. Its run record is in `water/README.md`.
- Tang and Werner (319 MB shapefile) and Xu version 3 (89 MB zip) are in `data/mines/` on the laptop, and as GeoParquet in EPSG:4326 in `data/mines/sources/`.

## Do this

1. **Reuse.** Write `mines/batch.py` with `submit seed|sprout`, `collect`, and `records`, built on the helpers in `roads/`, `energy/` and `water/` rather than copies of them. Where a helper is too specific, give it a parameter and keep the other layers' output the same.
2. **Satellite sources.** On the laptop, write Tang and Xu as two GeoParquet files, Xu with its year table joined and its `since` computed by the recipe's rule. Upload them, with a JSON record of rows and bytes, under the recipe's seed path in `sources/` (about 0.2 GB). Every seed task reads them.
3. **Seed job.** For each block, read the `base/land_use` row groups whose bbox meets it, and keep the quarry and landfill polygons whose centre is in the block. Add the Tang and Xu polygons whose centre is in the block. Give each Tang and OpenStreetMap row the earliest `since` of the Xu polygons it meets, in any block. Write `<block>.parquet` with the seed columns the recipe names, and a JSON record that counts rows by source and kind. Run it on spot `e2-standard-4` in `europe-west1`.
4. **Sprout job.** For each block, burn `sources` and `since` from the seed of that block and its eight neighbours, as task 01 did. Write `<block>.tif` only when a cell is marked, and a record for every block.
5. **Collect.** Write the VRT with no nodata, so a missing block reads 0, and the static STAC files from the recipe.
6. **Pilot.** Run the seed and the sprout for `20S_020E`, which holds the whole Katanga window, and `30S_020E`, which holds most of the Mpumalanga window. Record wall time, peak memory and bytes. Compare the windows with task 01, and redo the global estimate from these figures.
7. **Stop for approval.** Show the pilot figures, the window check and the revised cost. Start the full jobs only after the user approves.
8. **Full runs.** Before each submit, check that no other Batch job holds the 32-CPU quota. Submit the seed job, and the sprout job once every seed block has a record. After each submit, record the job id, the output path, and the status and cancel commands in `mines/README.md`, then return without waiting for the job.
9. **Check.** When both jobs have finished, cut the two windows from the VRT. Compare the cells by `sources` value and the dated cells with the task 01 tables, and compare the seed rows in each window too. Explain any difference. Footprints that cross a window edge may add cells along it, because task 01 read only the window, and Xu polygons outside a window may now date a footprint inside it.
10. **Records.** Write in `mines/README.md` how to run the jobs, and the run record with bytes stored, task-hours, peak memory, and the cost against the estimate. Delete the pilot's scratch objects after the full run. Update the Mines rows in `docs/pipelines.md`. Tests in `mines/` cover the block plan, the neighbour filter, and the cross-block year rule, without network.

## Do not

- Do not start the tiles. That is task 03.
- Do not register the sprout in `sprouts` or compute any place stat.
- Do not read Overture outside the jobs, apart from the pilot.
- Do not add a GitHub workflow that starts on push.
- Do not change the rules, bands or burn values in the recipe. If the check shows a need, stop and ask.

## Done when

- The seed is at `gs://nature-watch-bucket/seeds/mines/2026-10/v1/`, with the two satellite sources and one GeoParquet file and one record per block that has kept rows.
- The sprout is at `gs://nature-watch-bucket/sprouts/mines/2026-10/v1/`, with its COGs, VRT and STAC files.
- The two windows match task 01, or the difference is explained.
- `mines/README.md` holds the run record and cost, and `docs/pipelines.md` names the published objects.
- `python -m pytest cookbook`, `python -m pytest mines`, `python -m pytest water` and `python -m pytest roads` pass, each in its own session.
- There is one pull request into `main` in naturewatch-analysis and one into `develop` here with this file. Each links the other. Claude merges neither.

## How to work

Read `../naturewatch-analysis/CLAUDE.md` first. Branch `data/task-02-mines-seed-and-sprout` from `main` there, and use the analysis venv. Approving this file approves the upload of the two satellite sources and the two pilot jobs, which are expected to cost under $0.05 together. Write the full-run cost and stop before the full jobs. Do this task only. Do not commit secrets. Do not add AI or tool attribution.
