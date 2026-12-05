# Task 01 — Mines recipe and sample

Parcel: [Mines](../../parcels/mines.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-analysis. Start from `main`. This is the first task in the parcel.

## Goal

Compare the three mine-polygon datasets and OpenStreetMap quarries and mine sites on two windows, and answer the parcel's open questions with the user. Add the `mines` recipe. On the laptop, build a sample seed, sprout and tile archive for the windows, and write the expected cost of each global run. No Batch job, no transfer, no write to either bucket.

## Facts already stored

- The Mines parcel holds the candidate sources and the open questions: one source or a union, OpenStreetMap quarries, card and tile type, share-alike, and years on the map. Threat Layers holds the shared seed, sprout, tile, licence and cost rules.
- `energy/` and `water/` are the pattern: `seed.py`, `rules.py`, `sprout.py`, `tiles.py`, `render.py`, `preview.py`, `boxes.yaml`, `batch.py` and tests. `water/seed.py landuse` already reads every Overture `base/land_use` row in a window. `cookbook/recipes/dams-2026-10-v3.yaml` is the nearest recipe for an external polygon dataset joined with OpenStreetMap in one vector archive.
- The polygon burn (the cells inside a polygon) is in the power-sites and dams sprouts.
- The Energy and Water test folders each have a `rules.py`, so each test folder runs in its own pytest session.

## Do this

1. **Folder.** A new `mines/` folder with `README.md`, `requirements.txt`, `boxes.yaml`, the scripts below, and tests. Reuse the Energy and Water seed reader, sprout, STAC, tile and render code where they fit, instead of copying them.
2. **Windows.** Two 2° × 2° windows in `boxes.yaml`: Mpumalanga's coalfields around eMalahleni, with opencast coal, power-station ash and quarries, and the Katanga copper and cobalt belt around Kolwezi and Likasi, with large pits and artisanal digging. Add a few small check boxes inside them for the imagery check, including one with reclaimed land and one with quarries.
3. **Datasets.** Download Maus et al. version 2, Tang and Werner, and Xu et al. 2026 once each to `data/mines/`. For each, record the release, licence, attribution, feature count, total area, geometry, fields, file size, and what the fields hold: type, commodity, name, years. If a licence is not open, do not use that dataset.
4. **OpenStreetMap.** Count Overture `base/land_use` rows in the windows by `subtype` and `class`, and list the `source_tags` keys worth a card, such as `resource`, `operator` and `name`, with how often each is filled. Propose which classes count as a mine or quarry. Price a global read of those classes from the Parquet footers.
5. **Compared.** In both windows, overlay the four sources: the area each draws, the area only it draws, and the overlaps. Check a few of each against imagery: what each misses, what it draws that is not a mine, and how close its outlines are. Check Xu's first-mined and reclaimed years against older imagery at a few sites. Propose answers to the open questions: one source or a union and which outline wins where they overlap, OpenStreetMap quarries in or out, whether the share-alike licence is acceptable, and whether Xu's years are good enough for a year selector on the map.
6. **Seed for the windows.** The chosen sources as GeoParquet, with geometry, source, source id and the fields worth a card or a year.
7. **Sprout for the windows.** Burn onto the grid, EPSG:4326 at 0.00025°, as `uint8` COGs: the cells inside a footprint, with the band layout from step 5, such as a bit per source. If years are chosen for the map, propose how the sprout holds them, such as a first-mined year band. Record the COG bytes per window.
8. **Tile sample.** Vector PMTiles with Tippecanoe if the footprints carry a card, otherwise a raster in the roads share design. Choose the zoom range and how small footprints show zoomed out. Render each window at zoom 4, 8 and the top zoom with `mines/render.py`. Record tiles, bytes per zoom, the largest tile, wall time and peak memory.
9. **Global cost.** Scale the sample figures by the dataset sizes and the step 4 counts to estimate, for the seed, the sprout and the archive: the bytes stored, laptop or Batch, the machine hours, and the price at spot rates. Write the estimates in `cookbook/README.md`, with monthly storage.
10. **Recipe.** `cookbook/recipes/mines-2026-10-v1.yaml` with the sources and releases, the land-use classes, the rules, the attributes, the grid, the seed, the sprout band, and the tile path, encoding and zooms. Its comments point at `mines/README.md` for the measurements.
11. **Records.** How to run the scripts, the dataset comparison, the land-use counts, the rules and the sample sizes go in `mines/README.md`. Add the recipe to the status table in `docs/pipelines.md`. Tests in `mines/` cover the class and overlap rules and the burn on fixtures, without network.

## Stop for approval

Stop twice:

- **After step 5**, with the dataset facts, the land-use counts, the comparison and the proposed answers to the open questions. Get approval before building the seed and sprout.
- **After step 8**, with the renders and tile sizes. Get approval for the band layout, the tile type, the zooms, the card and the placeholder colours before writing them into the recipe.

## Do not

- Do not start a Batch job or a transfer, and do not write to either bucket.
- Do not read Overture beyond the land-use rows in the windows and the footers.
- Do not build anything for the map or the ledger.
- Do not register the sprout in `sprouts` or compute any place stat.
- Do not add a GitHub workflow that starts on push.

## Done when

- The recipe names the sources, the classes, the rules, the attributes, the grid, the seed, the sprout band and the tiles.
- `mines/README.md` holds the dataset comparison, the land-use counts, and the sample sizes, timings and renders.
- Each global run has a written cost in `cookbook/README.md`.
- The user answered the parcel's open questions and approved the band layout, the tile type and the zooms.
- `python -m pytest cookbook` and `python -m pytest mines` pass, each in its own session.
- One pull request into `main` in naturewatch-analysis, and one into `develop` here with this file and the parcel link. Each links the other. Claude merges neither.

## How to work

Read `../naturewatch-analysis/CLAUDE.md` first. Branch `feat/task-01-mines-recipe-and-sample` from `main` there. Use the analysis venv. Do this task only. Keep laptop reads to the windows, the check boxes and the footers. The Transport parcel may be running Batch jobs; this task starts none. Do not commit secrets. Do not add AI or tool attribution.
