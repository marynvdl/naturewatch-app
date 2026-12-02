# Task 01 — Water recipes and sample

Parcel: [Water](../../parcels/water.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-analysis. Start from `main`. This is the first task in the parcel.

## Goal

Choose the dam dataset, and check Overture land use for treatment plants and pumping stations. Add the `dams` and `water-works` recipes. On the laptop, build a sample of both sprouts and their vector archives for two windows, from the Energy seed and the dam dataset. Check them against imagery, choose the bands, the tiles and the zooms, and write the expected cost of each global run. No Batch job, no transfer, no write to either bucket.

## Facts already stored

- The Water parcel holds the sources, the two sprouts, the reservoir and OpenStreetMap-dam questions, and the map decisions (id `water`, Dams retired, few hues by shade). Threat Layers holds the shared seed, sprout, tile, licence and cost rules.
- `energy/` is the pattern: `seed.py`, `rules.py` reading the recipes, `sprout.py`, `tiles.py`, `render.py`, `preview.py`, `boxes.yaml`, `batch.py` and tests. `cookbook/recipes/power-sites-2026-10-v1.yaml` is the recipe pattern for a vector archive with a feature card.
- The Energy seed, `gs://nature-watch-bucket/seeds/infrastructure/overture/2026-10-21.0/`, holds every `base/infrastructure` row as GeoParquet per 10° block (11.6 GB): Overture `id`, `subtype`, `class`, primary name, OpenStreetMap id, `wikidata`, `source_tags`, `height`, `surface`, `level`, `bbox` and geometry. Globally it has 1,056,858 `water` rows and 2,180,019 `utility` rows. In the Energy windows, `water` held dams, weirs and drinking water, and `utility` held pipelines, covered reservoirs and water towers. No treatment plants or pumping stations were found.
- Reservoir water bodies in OpenStreetMap reach Overture as `base/water`, not as infrastructure.

## Do this

1. **Folder.** A new `water/` folder with `README.md`, `requirements.txt`, `boxes.yaml`, the scripts below, and tests. Reuse the Energy seed reader, sprout, STAC and tile code where they fit, instead of copying them.
2. **Windows.** Two 2° × 2° windows in `boxes.yaml`. The Orange River around Gariep and Vanderkloof dams has large reservoirs, irrigation canals and Karoo farm dams. A Lao window around Nam Theun 2 and Nam Ngum has large hydropower dams where OpenStreetMap is thinner. Add a few small check boxes inside them for the imagery check.
3. **Dam datasets.** Download Global Dam Watch, GRanD and GOODD once each to `data/water/`. For each, record the release, licence, attribution, feature counts, geometry, and the attributes useful on a card: name, river, year, height, main use and reservoir area. Recommend one, or one plus a gap-fill. If a dataset's licence is not open, do not use it.
4. **Schema check.** Read the windows from the Energy seed blocks. Count the `water` and `utility` rows by `class` and geometry type, and list the `source_tags` keys with how often each is filled, including `location`, `operator`, `name` and `substance`. Count Overture `base/land_use` rows by class in the windows, to see whether water and sewage treatment plants and pumping stations are there. Price a global read of those classes from the `footers` counts.
5. **Dams compared.** In both windows, match the chosen dataset's dams with the OpenStreetMap dams and reservoirs: matched, only in the dataset, and only in OpenStreetMap. Check a few of each against imagery. Propose whether unmatched OpenStreetMap dams join `dams`, with what size floor, and how the card tells the two sources apart.
6. **Classes and attributes.** Propose:
   - the classes kept for `water-works` (pipelines, canals, weirs, and plants if step 4 finds them), what happens to buried pipelines, and what happens to water towers, covered reservoirs and drinking water;
   - the band layout of each sprout;
   - the attributes kept for each card.

   Check the proposal against imagery at a few points per check box.
7. **Sprouts for the windows.** `water/sprout.py` burns both onto the grid, EPSG:4326 at 0.00025°, as `uint8` COGs:
   - `dams`: the cells inside a reservoir polygon, plus each dam's own cell;
   - `water-works`: the cells a kept line touches, and the cells inside a kept polygon.

   Record the COG bytes per window.
8. **Tile sample.** Vector archives with Tippecanoe, keeping the card attributes. Choose the zoom range, how dams and reservoirs show zoomed out, and whether pipelines and canals need a raster share below a zoom. Render each window at zoom 4, 8 and the top zoom with `water/render.py`. Record tiles, bytes per zoom, the largest tile, wall time and peak memory.
9. **Global cost.** Scale the sample figures by the seed's row counts and the dataset size to estimate, for each sprout and each archive: the bytes stored, laptop or Batch, the machine hours, and the price at spot rates. Write the estimates in `cookbook/README.md`, with monthly storage.
10. **Recipes.** `cookbook/recipes/dams-2026-10-v1.yaml` and `cookbook/recipes/water-works-2026-10-v1.yaml`, with the sources and releases, the classes, the rules, the attributes, the grid, the seed, the sprout band, and the tile path, encoding and zooms. Their comments point at `water/README.md` for the measurements.
11. **Records.** How to run the scripts, the dataset comparison, the schema counts, the class tables, the dam match, and the sample sizes go in `water/README.md`. Add both recipes to the status table in `docs/pipelines.md`. Tests in `water/` cover the class and dam-match rules and the burn on fixtures, without network.

## Stop for approval

Stop twice:

- **After step 6**, with the dataset comparison and recommendation, the schema and land-use counts, the dam match, and the proposed classes, bands and attributes. Get approval before building the sprouts.
- **After step 8**, with the renders and tile sizes. Get approval for the encodings, zooms and placeholder colours before writing them into the recipes.

## Do not

- Do not start a Batch job or a transfer, and do not write to either bucket.
- Do not read Overture beyond the seed blocks under the windows, the land-use rows in the windows, and the footers.
- Do not build anything for Rivers or the map.
- Do not register the sprouts in `sprouts` or compute any place stat.
- Do not add a GitHub workflow that starts on push.

## Done when

- Both recipes name the sources, the classes, the rules, the attributes, the grid, the seed, the sprout band, and the tiles.
- `water/README.md` holds the dataset comparison, the schema counts, the dam match, the class tables, and the sample sizes, timings and renders.
- Each global run has a written cost in `cookbook/README.md`.
- The user approved the dam dataset, the OpenStreetMap dams rule, the classes, the attributes, the encodings and the zooms.
- `python -m pytest cookbook water` passes.
- One pull request into `main` in naturewatch-analysis, and one into `develop` here with this file and the parcel link. Each links the other. Claude merges neither.

## How to work

Read `../naturewatch-analysis/CLAUDE.md` first. Branch `feat/task-01-water-recipes-and-sample` from `main` there. Use the analysis venv. Do this task only. Keep laptop reads to the windows and check boxes above. Do not commit secrets. Do not add AI or tool attribution.
