# Parcel: Transport

A [Threat Layers](threat-layers.md) parcel. Railways join roads in the Roads layer, which keeps its id `roads` and is retitled Transport. Rail is drawn distinct from roads.

*Started 27 November 2026 as notes. Defined 4 December 2026, while [Water](../archive/parcels/water.md) is still running. It is small, so it goes in the gap.*

## Goal

A person can turn on Transport, the layer that was Roads, and see the world's mapped railways beside its roads, drawn so a railway is not mistaken for a road. Zoomed out, the layer shows where rail reaches, the way Roads shows road share. Zoomed in, it shows working lines apart from disused and abandoned ones. The layer names its source, release and attribution.

Railways have their own `railways` sprout, so the ledger and the pressure sandbox weight rail apart from roads.

## Sources

- **Overture `transportation` segments with subtype `rail`** (OpenStreetMap, ODbL), the roads release `2026-10-21.0`. The Roads seed holds only road classes, so this parcel reads the release again for rail.

## Design

The shared design is in [Threat Layers](threat-layers.md#shared-design), and the Roads design is in the [Roads parcel](../archive/parcels/roads.md#design). For Transport:

- **Seed.** The kept rail segments as GeoParquet split by 10° block, with geometry, Overture `class`, `rail_flags`, OSM way id and name.
- **Sprout.** `railways`, one COG per 10° block on the roads grid, EPSG:4326 at 0.00025°. One band `status`: 3 working, 2 disused, 1 abandoned, set per part of a line from its flags, the highest winning in a cell. A cell is a rail cell when a line touches it.
- **Tiles.** A separate raster archive, `railways.pmtiles`, beside the roads one, zooms 0–11 in the roads share design. Each pixel carries the status as well as the share at every zoom, so an abandoned line stays apart when zoomed out. The encoding is in the `railways-2026-10-v1` recipe in naturewatch-analysis.
- **Map.** Rail is drawn in the Roads paint family, told apart by shade or pattern, with no new hue. Attribution: © OpenStreetMap contributors, Overture Maps Foundation, ODbL.

## Decisions

Made by the user on 4 December 2026.

- **Main lines only.** Standard and narrow gauge are kept. Light rail, subway, tram, monorail and funicular are left out. Overture puts abandoned and disused lines in class `unknown`, so an `unknown` line is kept only where it is flagged abandoned, disused or under construction. Lines under construction count as working.
- **Tunnels are left out**, since they do not cut the land above them.
- **Abandoned lines are kept**, because their embankments still cut habitat. Disused lines, whose track is still in place, are kept too. The seed keeps the flag, so the map and the sandbox can tell them apart from working lines.
- **The layer keeps the id `roads`** and is retitled Transport. Saved links and corrections on Roads keep working.
- **Status at every zoom, and a separate archive**, chosen after the task 01 sample.

## Deferred

- Stations, yards and level crossings, until the sandbox shows a need.
- Ports, airports and airstrips, which are transport too, in a later parcel if wanted.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop` in naturewatch-app, or into `main` in naturewatch-analysis. Task files are written when a task starts.

Water's Batch runs share the 32-CPU quota. Before a Batch run here, check that no Water job is running.

- [x] [Task 01 — Transport: recipe and sample](../archive/tasks/task-01-transport-recipe-and-sample.md) — naturewatch-analysis
  - *Goal:* List the rail classes and flags in the release and how often each occurs. Add the `railways` recipe. On the laptop, build a seed, sprout and tile sample for two windows, such as Gauteng with its dense network and a remote line such as the Trans-Gabon. Check the sample against imagery. Choose the band layout and whether the tiles are a separate archive or a roads version 2. Write the expected global cost and stop for approval.
- [x] [Task 02 — Transport: seed and sprout](../archive/tasks/task-02-transport-seed-and-sprout.md) — naturewatch-analysis
  - *Goal:* After approval, write the rail seed and the `railways` sprout with its VRT and STAC files, as task 01 prices it. Check the pilot against the sprout VRT before the full run. Record the run cost.
- [x] [Task 03 — Transport: PMTiles](../archive/tasks/task-03-transport-pmtiles.md) — naturewatch-analysis
  - *Goal:* After approval, build the archive, verify it, upload it with the immutable cache header, and record the run cost.
- [ ] [Task 04 — Railways on the map](../tasks/task-04-railways-on-the-map.md) — naturewatch-app
  - *Goal:* Add railways to the `roads` layer in `layers.json` and retitle it Transport. Paint rail apart from roads on both basemaps. Update `docs/user/data.md` and `docs/blueprint.md`. Run the catalog tests and a browser check.

## Done when

A person can turn on one layer and see roads and railways, told apart. The layer names its source and attribution. The `railways` sprout has its STAC files for the ledger. The sample was approved before the global runs. Costs are in the step READMEs in naturewatch-analysis. The catalog tests pass. No production deploy.
