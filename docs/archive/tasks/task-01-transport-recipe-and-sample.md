# Task 01 — Transport recipe and sample

Parcel: [Transport](../../parcels/transport.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-analysis. Start from `main`. This is the first task in the parcel.

## Goal

Add the `railways` recipe. On the laptop, build a sample seed, sprout and raster archive of main-line railways for two windows. Check them against imagery, settle what happens to rail of class `unknown`, choose the band, the encoding, the top zoom and the share shades, and choose between a separate `railways.pmtiles` and a roads version 2. Write the expected cost of each global run. No Batch job, no transfer, no write to either bucket.

## Facts already stored

- The Transport parcel holds the source, the decisions of 4 December 2026 (main lines only, abandoned and disused lines kept with their flag, layer id `roads` retitled Transport), and the open tile choice. Threat Layers holds the shared seed, sprout, tile, licence and cost rules.
- `roads/` is the pattern. `roads/seed.py` reads Overture `transportation` segments in a box with DuckDB, filtered by the recipe's `subtype` and classes, reading only the row groups whose `bbox` meets the box. Its `footers` command counts segment rows per 10° block from the Parquet footers, but every segment together, because a footer has no subtype counts. `roads/sprout.py`, `roads/tiles.py`, `roads/render.py`, `roads/blocks.py` and `roads/batch.py` hold the burn, the share pyramid, the renders and the Batch job.
- `cookbook/recipes/power-lines-2026-10-v1.yaml` is the nearest recipe: lines from Overture, one `uint8` band, all-touched burn, its own raster archive with a share below zoom 11 and the class at it.
- In Overture's schema, rail segments have subtype `rail`, a `class` among `standard_gauge`, `narrow_gauge`, `light_rail`, `subway`, `tram`, `monorail`, `funicular` and `unknown`, and `rail_flags` such as `is_abandoned`, `is_disused`, `is_under_construction`, `is_tunnel` and `is_bridge`. The schema check in step 3 confirms this for release `2026-10-21.0`.
- The global roads seed holds road classes only. Rail needs its own read of the release.

## Do this

1. **Folder.** A new `railways/` folder with `README.md`, `requirements.txt`, `boxes.yaml`, the scripts below, and tests. Reuse the roads seed reader, sprout, tiles and render code where they fit, instead of copying them.
2. **Windows.** Two 2° × 2° windows in `boxes.yaml`: Gauteng with its dense network of working and disused lines, and a remote line through forest, such as the Trans-Gabon between Booué and Lastoursville. Add a few small check boxes inside them for the imagery check, including at least one with abandoned track.
3. **Schema check.** For the windows, count rail segments and length by `class` and by each `rail_flags` value, and list how often `names` and the OpenStreetMap id are filled.
4. **Unknown and flags.** Check `unknown` segments against imagery and propose whether they are kept, as main line or not. Check that `is_abandoned` and `is_disused` lines are on the ground as embankments or track. Propose what happens to lines in a tunnel, which do not cut the land above them, and to lines under construction.
5. **Seed for the windows.** Main-line classes and the kept `unknown` rows, with geometry, `class`, the flags worth keeping, OpenStreetMap id and name, as GeoParquet.
6. **Sprout for the windows.** Burn onto the grid, EPSG:4326 at 0.00025°, as one `uint8` band, all-touched like roads. Propose the values: for example 1 abandoned, 2 disused, 3 working, the highest winning in a cell. Record the COG bytes per window.
7. **Tile sample.** A raster archive in the power-lines design, with a share below the top zoom and the band value at it. Choose the top zoom and the share shades, so a single line still shows at zoom 4–6. Render each window at zoom 4, 8 and the top zoom with roads drawn beneath, so the renders show rail told apart from roads. Record tiles, bytes per zoom, the largest tile, wall time and peak memory.
8. **Separate archive or roads version 2.** Recommend one, from the sample: what the map gains from one archive, against rebuilding and re-uploading the roads archive.
9. **Global cost.** Count rail rows per 10° block reading only the `subtype` and `bbox` columns, and record the bytes read. If that read would pass 1 GB, use the window share instead and say so. Scale the sample figures by the counts to estimate, for the seed, the sprout and the archive: the bytes stored, laptop or Batch, the machine type and hours, and the price at spot rates. Write the estimates in `cookbook/README.md`, with monthly storage.
10. **Recipe.** `cookbook/recipes/railways-2026-10-v1.yaml` with the release, the classes and flags kept, the grid, the seed, the sprout band, and the tile path, encoding and zooms. Its comments point at `railways/README.md` for the measurements.
11. **Records.** How to run the scripts, the schema counts, the class and flag decisions and the sample sizes go in `railways/README.md`. Add the recipe to the status table in `docs/pipelines.md`. Tests in `railways/` cover the class and flag rules and the burn on fixtures, without network.

## Stop for approval

Stop twice:

- **After step 4**, with the schema counts and the proposals for `unknown`, tunnels and lines under construction. Get approval before building the sprout.
- **After step 8**, with the renders, the tile sizes and the archive recommendation. Get approval for the band values, the encoding, the zooms and the archive choice before writing them into the recipe.

## Do not

- Do not start a Batch job or a transfer, and do not write to either bucket.
- Do not read more of Overture than the windows, the check boxes, the footers and the two columns of step 9.
- Do not change the roads seed, sprout, tiles or recipe.
- Do not register the sprout in `sprouts` or compute any place stat.
- Do not add a GitHub workflow that starts on push.

## Done when

- The recipe names the release, the classes and flags, the grid, the seed, the sprout band and the tiles.
- `railways/README.md` holds the schema counts, the class and flag decisions, and the sample sizes, timings and renders.
- Each global run has a written cost in `cookbook/README.md`.
- The user approved the `unknown`, tunnel and construction rules, the band values, the encoding, the zooms and the archive choice.
- `python -m pytest cookbook railways` passes.
- One pull request into `main` in naturewatch-analysis, and one into `develop` here with this file and the parcel link. Each links the other. Claude merges neither.

## How to work

Read `../naturewatch-analysis/CLAUDE.md` first. Branch `feat/task-01-transport-recipe-and-sample` from `main` there. Do this task only. Keep laptop reads to the windows, the check boxes and the two columns of step 9. The Water parcel may be running Batch jobs; this task starts none. Do not commit secrets. Do not add AI or tool attribution.
