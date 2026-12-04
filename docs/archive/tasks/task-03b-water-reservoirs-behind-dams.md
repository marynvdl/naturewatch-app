# Task 03b — Water: reservoirs behind dams

Parcel: [Water](../../parcels/water.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-analysis. Start from `main`. Task 03 is merged (analysis #50, app #500).

## Goal

Draw the water behind every dam, and each dam card once. Build `dams-2026-10-v2` and publish it as `gs://nature-watch-tiles/water/2026-10/v2/water.pmtiles`, with a new water seed and `dams` sprout. Record what the runs cost.

## Facts already stored

- The user made two decisions on 3 December 2026, recorded in the parcel's task line:
  - Besides the tagged reservoirs, an OpenStreetMap water polygon, pond or lake that an OpenStreetMap dam touches is a reservoir. Rivers stay out.
  - Each Global Dam Watch card is drawn once:
    - where the dam has a reservoir, on the reservoir polygon;
    - where it has none, on the matched OpenStreetMap wall, or on the point if there is no wall.
- The evidence, from Overture `2026-10-21.0`, with a dam touching a polygon within 0.0001° (about 10 m):

  | | Dams | Touch a tagged reservoir | Touch only other water polygons | Touch none |
  | --- | --- | --- | --- | --- |
  | Kruger | 281 | 46 | 212 (201 `water/water`, 10 `pond`, 1 `lake`) | 23 |
  | Orange | 220 | 75 | 78 | 67 |
  | Laos | 284 | 144 | 54 | 86 |

  Jones-se-Dam (31.75°E, 24.86°S) and Mlondozi Dam (31.93°E, 25.04°S) are `water/water` polygons tagged only `natural=water`. Dams also touch river polygons at weirs: 14 km² in Kruger and 52 km² in Laos.
- Global Dam Watch has 41,145 dams. 35,295 of them share their id with a reservoir polygon, and their attributes are identical. The other 5,850 are points only.
- Version 1 is published and stays:
  - the water seed at `gs://nature-watch-bucket/seeds/water/overture/2026-10-21.0/`, 2,102,557 rows, holding reservoirs, basins, canals and wastewater;
  - the `dams` and `water-works` sprouts at `.../sprouts/<id>/2026-10/v1/`;
  - `water/2026-10/v1/water.pmtiles`, 706,501,497 bytes.

  The runs are in `water/README.md`.
- `water/batch.py` runs `submit seed|sprout|tiles` and `collect`. `water/rules.py` holds the rules, and `water/tiles.py` the features and the per-block home rule. Each seed block writes a record, so a rerun skips finished blocks.
- The Energy seed at `gs://nature-watch-bucket/seeds/infrastructure/overture/2026-10-21.0/` holds the OpenStreetMap dams.

## Do this

1. **Recipe.** Add `cookbook/recipes/dams-2026-10-v2.yaml`, copied from v1 with:
   - `osm_reservoirs` that also take the `water/water`, `pond/pond` and `lake/lake` polygons an OpenStreetMap dam touches within `touch_deg: 0.0001`;
   - a seed at `gs://nature-watch-bucket/seeds/water/overture/2026-10-21.0/v2/`;
   - the sprout at `.../sprouts/dams/2026-10/v2/`;
   - the archive at `gs://nature-watch-tiles/water/2026-10/v2/water.pmtiles`.

   `water/rules.py` reads v2, and v1 stays as published. Point the `water-works` recipe's `tiles.path` at the v2 archive, since both layers share it. Its sprout is unchanged.
2. **Seed.** The seed job writes v2: the v1 rows, plus the `water/water`, `pond` and `lake` polygons whose home is the block and that an OpenStreetMap dam touches. It reads the dams of the block and its neighbours from the Energy seed. The record counts the new rows apart from the rest.
3. **Rules and cards.** A touched polygon is an OpenStreetMap reservoir and follows the v1 rules: it is dropped where it meets a Global Dam Watch reservoir. In the tiles:
   - a Global Dam Watch reservoir carries the dam's full card: the dam name with any OpenStreetMap name, height, year, use and the rest;
   - its dam point is a dot to zoom 9 with only `source`, and is not drawn from zoom 10;
   - a Global Dam Watch dam without a reservoir carries its card on the nearest matched OpenStreetMap wall, otherwise on its point from zoom 10;
   - OpenStreetMap walls and reservoirs keep their own cards.
4. **Sprout job.** Use `submit sprout --layers dams`, which writes only the `dams` sprout v2 with its VRT and STAC files. `water-works` v1 is not rewritten.
5. **Laptop check.** In the Orange and Laos windows, rebuild the features from the window reads, with an Overture read of the touched polygons in each window. Count the new reservoirs and cells against v1.
6. **Pilot.** Run the seed, sprout and tiles for `30S_030E`, which holds Kruger. The sprout and tiles go to scratch. Check that Jones-se-Dam and Mlondozi Dam have a reservoir polygon with a card, and that a Kruger dam's card shows once. Record the figures and redo the cost.
7. **Stop for approval.** Show the pilot, the Kruger and window checks, and the revised cost. Open the pilot in `water/preview.py` on port 5173. Start the full jobs only after the user approves.
8. **Full runs.** Submit the seed job, then the dams sprout once every seed block has a record, then the tiles. After each submit, record the job id, the output path, and the status and cancel commands in `water/README.md`, then return without waiting.
9. **Checks.**
   - Cut Orange and Laos from the v2 VRT. Cells only gain reservoir cells over v1, apart from any dam cell a new reservoir does not change.
   - The archive answers 206 with CORS and the cache header, and names its sources.
   - At zoom 13 in Orange, every v1 card is still there unless step 3 moves it.
   - Open the published v2 in the preview over Kruger.
10. **Records.** Write the run records and costs in `water/README.md` and the v2 objects in `docs/pipelines.md`. Delete the scratch. Tests in `water/` cover the touch rule (a pond a dam touches is kept, a river is not, a polygon meeting a Global Dam Watch reservoir is dropped), the cards in step 3, and the seed's dam read across a block edge.

## Do not

- Do not overwrite or delete any v1 object.
- Do not change the `water-works` rules, sprout or classes, or the zooms and Tippecanoe flags.
- Do not touch the app catalog. That is task 04.
- Do not register the sprouts in `sprouts` or compute any place stat.
- Do not build or push a new image, and do not add a GitHub workflow that starts on push.

## Done when

- The v2 seed, the `dams` v2 sprout with its VRT and STAC files, and `water/2026-10/v2/water.pmtiles` exist. The archive has the immutable cache header and answers 206 with CORS.
- Jones-se-Dam and Mlondozi Dam show their water, each Global Dam Watch card is drawn once, and the window checks are explained.
- `water/README.md` holds the run records and costs, and `docs/pipelines.md` names the v2 objects. No virtual machine is left running, and the scratch is deleted.
- `python -m pytest` passes in `cookbook`, `water` and `energy`, each run on its own.
- There is one pull request into `main` in naturewatch-analysis and one into `develop` here with this file. Each links the other. Claude merges neither.

## How to work

Read `../naturewatch-analysis/CLAUDE.md` first. Branch `data/task-03b-water-reservoirs-behind-dams` from `main` there, and use the analysis venv. Approving this file approves the three Kruger pilots, which are expected to cost under $0.05 together, and small Overture reads of the two windows. Write the full-run cost and stop before the full jobs. Do this task only. Do not commit secrets. Do not add AI or tool attribution.
