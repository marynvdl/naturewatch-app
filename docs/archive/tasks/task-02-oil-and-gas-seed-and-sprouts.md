# Task 02 — Oil and gas: seed and sprouts

Parcel: [Oil and Gas](../../parcels/oil-and-gas.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-analysis. Start from `main`. Task 01 is merged (analysis #59, app #516).

## Goal

Write the Oil and gas seeds and the `pipelines` and `oil-gas-sites` sprouts, with VRTs and static STAC files, as hand-started Batch jobs. Check the two task 01 windows against the global outputs, and record what each run cost.

## Facts already stored

- `cookbook/recipes/pipelines-2026-10-v1.yaml` and `oil-gas-sites-2026-10-v1.yaml` hold the sources, the status and tag rules, the merge, the year rule, the grid, the seed and sprout paths, the bands and the compression. `oil_gas/rules.py` reads them. `oil_gas/sprout.py` holds the seed rows for a window (`features`: candidates, the untagged rule, the merge in parallel pieces, the GEM match, the sites) and the burns (`window`).
- `oil_gas/README.md` holds the task 01 figures for each window: kept km by source, sites by kind, cells and dated cells per sprout, and COG bytes.
- The expected cost is in `cookbook/README.md` under `pipelines-2026-10-v1 and oil-gas-sites-2026-10-v1`: sources 1.0–1.5 GB from the laptop; seed about $0.10–0.20 on spot `e2-highmem-2`, 0.6–1.1 GB; sprouts about $0.25–0.45, 2–3.5 GB. The densest blocks are `50N_120W` (Alberta, 348,424 km of OGIM lines) and `30N_100W` (Texas, 1,294,194 wells).
- `mines/batch.py` is the pattern, built on `roads/batch.py`, `water/batch.py` and `energy/batch.py`: 10° blocks named from the south-west corner, a row stored in the block that holds the centre of its bbox, task groups of similar weight, a JSON record written last for each block so a rerun skips finished blocks, `--pilot <blocks>` and `--approved`, a sprout block burned from its own seed and its eight neighbours', and `collect` for the VRT and STAC files. Its run record is in `mines/README.md`.
- The GEM trackers and OGIM v3.1 are in `data/oil_gas/gem/` and `data/oil_gas/ogim/` on the laptop, and the GEM files as GeoParquet in `data/oil_gas/sources/`. The OpenStreetMap pipelines are in the Energy seed at `gs://nature-watch-bucket/seeds/infrastructure/overture/2026-10-21.0/`, in the bucket's region.

## Do this

1. **Reuse.** Write `oil_gas/batch.py` with `submit seed|sprout`, `collect`, and `records`, built on the helpers in `roads/`, `water/` and `mines/` rather than copies of them. Split `oil_gas/sprout.py`'s window code where needed so a block and a window run the same rules. Where a helper is too specific, give it a parameter and keep the other layers' output the same.
2. **Sources.** On the laptop, write the GEM pipelines and LNG terminals and the OGIM layers the recipes use (pipelines, wells, the facility layers, flares, and fields for the untagged rule) as GeoParquet in EPSG:4326, sorted by block so a task reads only its row groups. Upload them, with a JSON record of rows and bytes, under the pipelines seed path in `sources/` (1.0–1.5 GB). Every seed task reads them.
3. **Seed job.** For each block, read the sources and the Energy seed pipelines in the block and a margin around it: 5 km for the untagged rule and 500 m for the merge. Apply the recipes' rules as task 01 did, and keep the rows whose bbox centre is in the block. Write `<block>.parquet` under each recipe's seed path, with the seed columns the recipe names, and a JSON record that counts lines and km by source, status and proposed, and sites by kind. Run it on spot `e2-highmem-2` in `europe-west1`.
4. **Sprout job.** For each block, burn `pipelines` (`sources`, `since`) and `oil-gas-sites` (`kind`, `since`) from the seed of that block and its eight neighbours, as task 01 did. Write `<block>.tif` for each sprout only when a cell is marked, and a record for every block.
5. **Collect.** Write each sprout's VRT with no nodata, so a missing block reads 0, and the static STAC files from the recipes.
6. **Pilot.** Run the seed and the sprouts for `00N_000E` (the Niger Delta window), `30N_110W` (the Permian window), and the two densest blocks, `50N_120W` and `30N_100W`, to measure the worst wall time and memory. Record wall time, peak memory and bytes. Compare the windows with task 01, and redo the global estimate from these figures.
7. **Stop for approval.** Show the pilot figures, the window check and the revised cost. Start the full jobs only after the user approves.
8. **Full runs.** Before each submit, check that no other Batch job holds the 32-CPU quota. Submit the seed job, and the sprout job once every seed block has a record. After each submit, record the job id, the output path, and the status and cancel commands in `oil_gas/README.md`, then return without waiting for the job.
9. **Check.** When both jobs have finished, cut the two windows from the VRTs. Compare the cells by `sources` and `kind` value and the dated cells with the task 01 tables, and compare the seed rows in each window too. Explain any difference. Lines that cross a window edge may now be merged or kept differently, because task 01 read only the window.
10. **Records.** Write in `oil_gas/README.md` how to run the jobs, and the run record with bytes stored, task-hours, peak memory, and the cost against the estimate. Delete the pilot's scratch objects after the full run. Update the Oil and gas rows in `docs/pipelines.md`. Tests in `oil_gas/` cover the block plan, the margin and neighbour filters, and a line merged across a block edge, without network.

## Do not

- Do not start the tiles. That is task 03.
- Do not register the sprouts in `sprouts` or compute any place stat.
- Do not read the Energy seed on the laptop beyond the task 01 blocks and the footers.
- Do not commit the Global Energy Monitor or OGIM files.
- Do not add a GitHub workflow that starts on push.
- Do not change the rules, bands or burn values in the recipes. If the check shows a need, stop and ask.

## Done when

- The seeds are at `gs://nature-watch-bucket/seeds/pipelines/2026-10/v1/` and `gs://nature-watch-bucket/seeds/oil-gas-sites/2026-10/v1/`, with the sources and one GeoParquet file and one record per block that has kept rows.
- The sprouts are at `gs://nature-watch-bucket/sprouts/pipelines/2026-10/v1/` and `gs://nature-watch-bucket/sprouts/oil-gas-sites/2026-10/v1/`, each with its COGs, VRT and STAC files.
- The two windows match task 01, or the difference is explained.
- `oil_gas/README.md` holds the run record and cost, and `docs/pipelines.md` names the published objects.
- `python -m pytest cookbook`, `python -m pytest oil_gas`, `python -m pytest mines`, `python -m pytest water` and `python -m pytest roads` pass, each in its own session.
- There is one pull request into `main` in naturewatch-analysis and one into `develop` here with this file. Each links the other. Claude merges neither.

## How to work

Read `../naturewatch-analysis/CLAUDE.md` first. Branch `data/task-02-oil-and-gas-seed-and-sprouts` from `main` there, and use the analysis venv. Approving this file approves the upload of the sources (about $0.03 a month stored) and the four-block pilot jobs, which are expected to cost under $0.05 together. Write the full-run cost and stop before the full jobs. Do this task only. Do not commit secrets. Do not add AI or tool attribution.
