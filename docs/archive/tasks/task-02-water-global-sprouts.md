# Task 02 — Water: global sprouts

Parcel: [Water](../../parcels/water.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-analysis. Start from `main`. Task 01 is merged (analysis #48, app #491).

## Goal

Write the Overture `base/water` seed and the Global Dam Watch seed. Then build the `dams` and `water-works` sprouts, with a VRT and static STAC files for each, as hand-started Batch jobs. Check the two task 01 windows against the global outputs, and record what each run cost.

## Facts already stored

- `cookbook/recipes/dams-2026-10-v1.yaml` and `water-works-2026-10-v1.yaml` hold the sources, rules, grid, seed and sprout paths, bands, and compression. `water/rules.py` reads them, and its `dams_query` and `works_query` hold the rules as SQL. `water/seed.py` and `water/sprout.py` build both sprouts for a window on the laptop.
- `water/README.md` holds the task 01 figures for each window: features, marked cells by kind, and COG bytes.
- The expected cost is in `cookbook/README.md` under the water recipes. It is about $0.15–0.30 for the water seed, about $0.20–0.40 for both sprouts, 3–10 GB of seed, and 1.4–3 GB of sprouts. `data/water/footers-base-water.json` counts 66,814,038 `base/water` rows in 32 files.
- The Energy seed is already at `gs://nature-watch-bucket/seeds/infrastructure/overture/2026-10-21.0/`. Dams, weirs and pipelines are read from there.
- `energy/batch.py` is the pattern, built on `roads/batch.py` and `roads/blocks.py`. It covers 10° blocks named from the south-west corner, a row stored in the block that holds the centre of its `bbox`, and at most 20 tasks of similar weight by the footer counts. It writes a JSON record for each block last, so a rerun skips finished blocks. It has `--pilot <block>` and `--approved`. A sprout block is burned from its own seed and its eight neighbours', in strips, and `collect` writes the VRT and STAC files. Its run record and pilot figures are in `energy/README.md` under Task 02.
- On 3 December 2026, Overture still served `2026-10-21.0`, beside `2026-11-18.0`.

## Do this

1. **Reuse.** Write `water/batch.py` with `submit seed|sprout`, `collect`, and `records`, built on the helpers in `roads/` and `energy/batch.py` rather than copies of them. Where a helper is too Energy-specific, give it a parameter and keep the Energy output the same.
2. **Global Dam Watch seed.** On the laptop, write `GDW_barriers_v1_0` and `GDW_reservoirs_v1_0` from `data/water/gdw/` as two GeoParquet files. Upload them to the recipe's `seed.gdw.path` (about 60 MB) with a JSON record of rows and bytes. Every sprout task reads them whole.
3. **Water seed job.** For each block, read the `base/water` row groups whose bbox meets it. Keep the rows the recipes use (reservoir and basin, canal, wastewater) whose centre is in the block. Write `<block>.parquet` with the columns the rules and cards need and a JSON record under `seed.water.path`. The record counts rows by subtype and class. Run it on spot `e2-standard-4` in `europe-west1`, as Energy did.
4. **Sprout job.** One task per block group writes both sprouts. For each block, burn `dams` and `water-works` from the infrastructure and water seeds of that block and its eight neighbours, and from Global Dam Watch features that meet it, using the task 01 rules. An OpenStreetMap reservoir is tested against every Global Dam Watch reservoir it meets, not just those in its own block. Write `<block>.tif` for each sprout only when a cell is marked, and write a record for every block.
5. **Collect.** Write a VRT for each sprout with no nodata, so a missing block reads 0, and the static STAC files from each recipe.
6. **Pilot.** Run the water seed and the sprout for `10N_100E` as pilot jobs. It holds the whole Laos window and the dense reservoirs of north-east Thailand. Record wall time, peak memory and bytes. Compare the Laos window with task 01, and redo the global estimate from these figures.
7. **Stop for approval.** Show the pilot figures, the Laos check, and the revised cost. Start the full jobs only after the user approves.
8. **Full runs.** Submit the water seed job. Submit the sprout job once every seed block has a record. After each submit, record the job id, the output path, and the status and cancel commands in `water/README.md`, then return without waiting for the job.
9. **Check.** When both jobs have finished, cut the Orange and Laos windows from the two VRTs. Compare the cells by value with the task 01 tables, and compare the seed rows in each window too. Explain any difference. Features that cross a window edge may add cells along it, because task 01 read only the window.
10. **Records.** Write in `water/README.md` how to run the jobs, and the run record with bytes stored, task-hours, peak memory, and the cost against the estimate. Delete the pilot's scratch objects after the full run. Update the water rows in `docs/pipelines.md`. Tests in `water/` cover the block plan, the neighbour filter, and the cross-block reservoir match, without network.

## Do not

- Do not start the tiles. That is task 03.
- Do not register the sprouts in `sprouts` or compute any place stat.
- Do not read Overture outside the jobs, apart from the pilot.
- Do not add a GitHub workflow that starts on push.
- Do not change the rules, bands or burn values in the recipes. If the check shows a need, stop and ask.

## Done when

- The water seed is at `gs://nature-watch-bucket/seeds/water/overture/2026-10-21.0/`, with one GeoParquet file and one record per block that has kept rows. The Global Dam Watch seed is at `gs://nature-watch-bucket/seeds/dams/gdw/1.0/`.
- The sprouts are at `gs://nature-watch-bucket/sprouts/dams/2026-10/v1/` and `gs://nature-watch-bucket/sprouts/water-works/2026-10/v1/`, each with its COGs, VRT and STAC files.
- The two windows match task 01, or the difference is explained.
- `water/README.md` holds the run record and cost, and `docs/pipelines.md` names the published objects.
- `python -m pytest cookbook water energy roads` passes.
- There is one pull request into `main` in naturewatch-analysis and one into `develop` here with this file. Each links the other. Claude merges neither.

## How to work

Read `../naturewatch-analysis/CLAUDE.md` first. Branch `data/task-02-water-global-sprouts` from `main` there, and use the analysis venv. Approving this file approves the Global Dam Watch upload and the two pilot jobs, which are expected to cost under $0.05 together. Write the full-run cost and stop before the full jobs. Do this task only. Do not commit secrets. Do not add AI or tool attribution.
