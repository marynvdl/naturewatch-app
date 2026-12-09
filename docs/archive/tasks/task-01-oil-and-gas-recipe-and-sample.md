# Task 01 — Oil and gas recipe and sample

Parcel: [Oil and Gas](../../parcels/oil-and-gas.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-analysis. Start from `main`. This is the first task in the parcel.

## Goal

Compare the Global Energy Monitor, OGIM and OpenStreetMap pipelines on two windows, check OGIM's wells and facilities there, and answer the parcel's open questions with the user. Add the recipes. On the laptop, build a sample seed, sprouts and tile archive for the windows, and write the expected cost of each global run. No Batch job, no transfer, no write to either bucket.

## Facts already stored

- The Oil and Gas parcel holds the sources and the open questions: pipeline source or union, proposed pipelines, route accuracy, OGIM categories and licence blocks, well coverage, and years on the map. Threat Layers holds the shared seed, sprout, tile, licence and cost rules.
- `energy/`, `water/` and `mines/` are the pattern: `seed.py`, `rules.py`, `sprout.py`, `tiles.py`, `render.py`, `preview.py`, `boxes.yaml`, `batch.py` and tests. `mines/compare.py` compares sources in a window.
- The Overture `base/infrastructure` rows, pipelines included, are already in the Energy seed at `gs://nature-watch-bucket/seeds/infrastructure/overture/2026-10-21.0/`. `water/seed.py` reads it, and `water/rules.py` keeps only water pipelines by `substance`.
- The line burn (the cells a line touches) is in the power-lines and roads sprouts. The point and polygon burns are in the power-sites, dams and mines sprouts. `cookbook/recipes/power-sites-2026-10-v1.yaml` and `water-works-2026-10-v1.yaml` are the nearest recipes.
- The Energy, Water and Mines test folders each have a `rules.py`, so each test folder runs in its own pytest session.

## Do this

1. **Folder.** A new `oil_gas/` folder with `README.md`, `requirements.txt`, `boxes.yaml`, the scripts below, and tests. Reuse the Energy, Water and Mines seed reader, sprout, STAC, tile, compare and render code where they fit, instead of copying them.
2. **Windows.** Two 2° × 2° windows in `boxes.yaml`: the Niger Delta, with pipelines, flow stations, flaring, and thin government well data; and the Permian Basin in Texas and New Mexico, with dense wells and gathering lines from open government data. Add a few small check boxes inside them for the imagery check, including one with a pipeline that only one source draws.
3. **Datasets.** The user downloads the Global Oil Infrastructure Tracker and the Global Gas Infrastructure Tracker from Global Energy Monitor's form into `data/oil_gas/gem/`. Download OGIM v3.1 from Zenodo (24 November 2026, newer than the v2.7 the parcel first named) once to `data/oil_gas/ogim/`. For each, record the release, licence, attribution, feature count by layer, pipeline length, geometry, fields, file size, and what the fields hold: kind, status, operator, name, dates. Read OGIM's schema from the file, not the catalog page.
4. **OpenStreetMap.** From the Energy seed, count pipelines in the windows by `substance` and other tags, and the oil and gas sites the theme holds, by class. List the `source_tags` keys worth a card, with how often each is filled. Count how many untagged pipelines lie along oil or gas features. Price a global read of those rows from the Parquet footers.
5. **Compared.** In both windows, overlay the three pipeline sources: the length each draws, the length only it draws, and how far apart they run where they draw the same line. Check a few against imagery: what each misses, what it draws that is not there, and whether the routes hold at 28 m. Check OGIM wells and facilities against imagery for coverage and position. Propose answers to the open questions: one pipeline source or a union and which line wins, proposed and under-construction pipelines, a buffer or none, the OGIM categories and whether fields and licence blocks are shown, wells only where coverage is good or everywhere, and years on the map.
6. **Seed for the windows.** The chosen sources as GeoParquet, with geometry, source, source id, kind, and the fields worth a card or a year.
7. **Sprouts for the windows.** Burn onto the grid, EPSG:4326 at 0.00025°, as `uint8` COGs: `pipelines`, the cells a pipeline touches, and `oil-gas-sites`, the cells a well or facility falls in or a site polygon covers, with the band layout from step 5, such as a `kind` band and a bit per source. Record the COG bytes per window.
8. **Tile sample.** Vector PMTiles with Tippecanoe. Choose the zoom range, how wells show zoomed out where they are dense, and the card fields. Render each window at zoom 4, 8 and the top zoom with `oil_gas/render.py`. Record tiles, bytes per zoom, the largest tile, wall time and peak memory.
9. **Global cost.** Scale the sample figures by the dataset sizes and the step 4 counts to estimate, for the seed, each sprout and the archive: the bytes stored, laptop or Batch, the machine hours, and the price at spot rates. Write the estimates in `cookbook/README.md`, with monthly storage.
10. **Recipes.** `cookbook/recipes/pipelines-2026-10-v1.yaml` and `oil-gas-sites-2026-10-v1.yaml`, with the sources and releases, the OpenStreetMap tags, the rules, the attributes, the grid, the seed, the sprout bands, and the tile path, encoding and zooms. Their comments point at `oil_gas/README.md` for the measurements. If step 5 settles other sprout names, use those.
11. **Records.** How to run the scripts, the dataset comparison, the OpenStreetMap counts, the rules and the sample sizes go in `oil_gas/README.md`. Add the recipes to the status table in `docs/pipelines.md`. Tests in `oil_gas/` cover the kind, status and overlap rules and the burns on fixtures, without network.

## Stop for approval

Stop three times:

- **After step 3** if the Global Energy Monitor files are not in `data/oil_gas/gem/`, and ask the user to download them.
- **After step 5**, with the dataset facts, the OpenStreetMap counts, the comparison and the proposed answers to the open questions. Get approval before building the seed and sprouts.
- **After step 8**, with the renders and tile sizes. Get approval for the band layout, the zooms, the card and the placeholder colours before writing them into the recipes.

## Do not

- Do not start a Batch job or a transfer, and do not write to either bucket.
- Do not read the Energy seed beyond the windows and the footers.
- Do not commit the Global Energy Monitor or OGIM files.
- Do not build anything for the map or the ledger.
- Do not register the sprouts in `sprouts` or compute any place stat.
- Do not add a GitHub workflow that starts on push.

## Done when

- The recipes name the sources, the tags, the rules, the attributes, the grid, the seed, the sprout bands and the tiles.
- `oil_gas/README.md` holds the dataset comparison, the OpenStreetMap counts, and the sample sizes, timings and renders.
- Each global run has a written cost in `cookbook/README.md`.
- The user answered the parcel's open questions and approved the band layout, the zooms and the card.
- `python -m pytest cookbook` and `python -m pytest oil_gas` pass, each in its own session.
- One pull request into `main` in naturewatch-analysis, and one into `develop` here with this file and the parcel link. Each links the other. Claude merges neither.

## How to work

Read `../naturewatch-analysis/CLAUDE.md` first. Branch `feat/task-01-oil-and-gas-recipe-and-sample` from `main` there. Use the analysis venv. Do this task only. Keep laptop reads to the windows, the check boxes and the footers. Do not commit secrets. Do not add AI or tool attribution.
