# Parcel: Transport

A [Threat Layers](threat-layers.md) parcel. Railways join roads in the Roads layer, which keeps its id `roads` and is retitled Transport. Rail is drawn distinct from roads.

*Started 27 November 2026 as notes. Defined 4 December 2026, while [Water](water.md) is still running. It is small, so it goes in the gap.*

## Goal

A person can turn on Transport, the layer that was Roads, and see the world's mapped railways beside its roads, drawn so a railway is not mistaken for a road. Zoomed out, the layer shows where rail reaches, the way Roads shows road share. Zoomed in, it shows working lines apart from disused and abandoned ones. The layer names its source, release and attribution.

Railways have their own `railways` sprout, so the ledger and the pressure sandbox weight rail apart from roads.

## Sources

- **Overture `transportation` segments with subtype `rail`** (OpenStreetMap, ODbL), the roads release `2026-10-21.0`. The Roads seed holds only road classes, so this parcel reads the release again for rail.

## Design

The shared design is in [Threat Layers](threat-layers.md#shared-design), and the Roads design is in the [Roads parcel](../archive/parcels/roads.md#design). For Transport:

- **Seed.** Rail segments as GeoParquet split by 10° block, with geometry, Overture `class`, OSM way id, name, and the attributes task 01 finds worth keeping, with `rail_flags` for disused and abandoned track.
- **Sprout.** `railways`, one COG per 10° block on the roads grid, EPSG:4326 at 0.00025°. A cell is a rail cell when a rail line touches it. The band layout tells working from disused and abandoned lines, as task 01 sets.
- **Tiles.** Raster, in the cropland version 3 and roads design: a share pyramid with the class at the top zoom, zoom 11. Task 01 chooses between a separate `railways.pmtiles` archive and a roads version 2 that holds both. A separate archive leaves the roads archive untouched.
- **Map.** Rail is drawn in the Roads paint family, told apart by shade or pattern, with no new hue. Attribution: © OpenStreetMap contributors, Overture Maps Foundation, ODbL.

## Decisions

Made by the user on 4 December 2026.

- **Main lines only.** Standard and narrow gauge are kept. Light rail, subway, tram, monorail and funicular are left out. Task 01 reports how often `unknown` occurs and what it looks like on imagery, and proposes whether it is kept.
- **Abandoned lines are kept**, because their embankments still cut habitat. Disused lines, whose track is still in place, are kept too. The seed keeps the flag, so the map and the sandbox can tell them apart from working lines.
- **The layer keeps the id `roads`** and is retitled Transport. Saved links and corrections on Roads keep working.

## Deferred

- Stations, yards and level crossings, until the sandbox shows a need.
- Ports, airports and airstrips, which are transport too, in a later parcel if wanted.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop` in naturewatch-app, or into `main` in naturewatch-analysis. Task files are written when a task starts.

Water's Batch runs share the 32-CPU quota. Before a Batch run here, check that no Water job is running.

- [ ] [Task 01 — Transport: recipe and sample](../tasks/task-01-transport-recipe-and-sample.md) — naturewatch-analysis
  - *Goal:* List the rail classes and flags in the release and how often each occurs. Add the `railways` recipe. On the laptop, build a seed, sprout and tile sample for two windows, such as Gauteng with its dense network and a remote line such as the Trans-Gabon. Check the sample against imagery. Choose the band layout and whether the tiles are a separate archive or a roads version 2. Write the expected global cost and stop for approval.
- [ ] Task 02 — Transport: seed and sprout — naturewatch-analysis
  - *Goal:* After approval, write the rail seed and the `railways` sprout with its VRT and STAC files, as task 01 prices it. Check the pilot against the sprout VRT before the full run. Record the run cost.
- [ ] Task 03 — Transport: PMTiles — naturewatch-analysis
  - *Goal:* After approval, build the archive, verify it, upload it with the immutable cache header, and record the run cost.
- [ ] Task 04 — Railways on the map — naturewatch-app
  - *Goal:* Add railways to the `roads` layer in `layers.json` and retitle it Transport. Paint rail apart from roads on both basemaps. Update `docs/user/data.md` and `docs/blueprint.md`. Run the catalog tests and a browser check.

## Done when

A person can turn on one layer and see roads and railways, told apart. The layer names its source and attribution. The `railways` sprout has its STAC files for the ledger. The sample was approved before the global runs. Costs are in the step READMEs in naturewatch-analysis. The catalog tests pass. No production deploy.
