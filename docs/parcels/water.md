# Parcel: Water

The second [Threat Layers](threat-layers.md) parcel. One Water layer in the Pressures group shows dams with their reservoirs, and water works: pipelines, canals and weirs. Treatment plants and pumping stations are added too if task 01 finds them. It replaces the Dams layer, which draws an unsourced Mapbox tileset ([data.md](../user/data.md#dams)).

*Started 27 November 2026 as notes. Defined 2 December 2026, after [Energy](../archive/parcels/energy.md).*

## Goal

A person can turn on Water and see dams, the reservoirs behind them, and pipelines, canals and weirs. Clicking a dam shows its name, river, year, height and main use, where the data records them. Clicking a water work shows its kind, name and operator. The layer names its sources, releases and attribution.

Each kind has a sprout, so the ledger and the pressure sandbox read flooded land and water works separately.

## Sources

- **A dam dataset** for dams and reservoirs. Task 01 compares Global Dam Watch, GRanD and GOODD and records each licence. A dataset without an open licence is not used. Global Dam Watch and GRanD carry reservoir polygons and dam attributes. GOODD has more dams, but as points only.
- **Overture `base/infrastructure`** (OpenStreetMap, ODbL), release `2026-10-21.0`, read from the Energy seed at `gs://nature-watch-bucket/seeds/infrastructure/overture/2026-10-21.0/`, so Overture is not read again. Its `water` subtype holds dams, weirs and drinking water. Its `utility` subtype holds pipelines, covered reservoirs and water towers. Energy task 01 found no treatment plants or pumping stations in it.
- **Overture land use**, only checked in task 01, for water and sewage treatment plants and pumping stations. It joins only if they are there in the sample windows, and its read is priced in task 01.

## Design

The shared design is in [Threat Layers](threat-layers.md#shared-design). For Water:

- **Sprouts.** `dams`: the cells inside a reservoir polygon, plus the dam's own cell. A dam without a reservoir marks its cell only. `water-works`: the cells a pipeline, canal or weir touches, and the cells inside a plant if plants join. Task 01 sets the bands and decides whether buried pipelines are left out, as underground power lines are.
- **Dams and OpenStreetMap dams.** The dam dataset is the main source for dams. Task 01 matches it with OpenStreetMap dams, including small farm dams such as those in the Karoo, and proposes whether unmatched OpenStreetMap dams join, and how they are told apart on the card.
- **Tiles.** Vector, from the seed and the dam dataset, with a feature card. Task 01 chooses whether pipelines and canals need a raster share zoomed out, as power lines do.
- **Map.** One Water toggle with id `water`. The Dams entry and its `dam-test-tiles` source are removed. Paint follows the Energy rule of few hues told apart by shade and no outlines: blues for water, distinct from Energy's hydro blue where the two show together.

## Deferred

- **Rivers.** River fragmentation and flow, from free-flowing rivers data, in a later parcel that replaces the Rivers placeholder.
- **Treatment plants and pumping stations** from Overture buildings or another source, if task 01 finds them neither in `base/infrastructure` nor in land use.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop` in naturewatch-app, or into `main` in naturewatch-analysis. Task files are written when a task starts.

- [ ] [Task 01 — Water: recipes and sample](../tasks/task-01-water-recipes-and-sample.md) — naturewatch-analysis
  - *Goal:* Compare the dam datasets and their licences. Check Overture land use for treatment plants and pumping stations. Add the `dams` and `water-works` recipes. On the laptop, build a sample from the Energy seed and the chosen dam dataset for two windows, such as the Karoo with its farm dams and one river basin with large hydropower dams. Check the sample against imagery and choose the tiles and zooms. Write the expected global cost and stop for approval.
- [ ] Task 02 — Water: global sprouts — naturewatch-analysis
  - *Goal:* After approval, write both sprouts with their VRT and STAC files, from the Energy seed and the dam dataset, on the laptop or on Batch as task 01 prices it. Check the sample windows against task 01. Record the run cost.
- [ ] Task 03 — Water: PMTiles — naturewatch-analysis
  - *Goal:* After approval, build the archives, verify them, upload them with the immutable cache header, and record the run cost.
- [ ] Task 04 — Water on the map — naturewatch-app
  - *Goal:* Replace the Dams entry with the Water layer in `layers.json`, with the feature card and a `corrections` block, and update `docs/user/data.md` and `docs/blueprint.md`. Run the catalog tests and a browser check.

## Done when

A person can turn on Water and see dams, reservoirs and water works, and can click any of them for details. The Dams layer and its unsourced tileset are gone. The layer names its sources and attribution. Both sprouts have their STAC files for the ledger. The sample was approved before the global runs. Costs are in the step READMEs in naturewatch-analysis. The catalog tests pass. No production deploy.
