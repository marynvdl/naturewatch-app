# Parcel: Stats Ledger

Resumes the Stats Pipeline. Each raster is tallied once onto coarse cells, and every place is summed from those cells, so overlapping places (countries, continents, ecoregions, parks) do not read the same pixels again.

*Started 26 November 2026 as notes, from the user's brainstorm. Defined on 10 December 2026, after the [Threat Layers](../archive/parcels/threat-layers.md) parcels. The user chose every sprout as a column, Buildings sprout v2 first, Hansen tree loss in this parcel, and the new stats on the place profile. It starts after [Dam Years](../archive/parcels/dam-years.md) and [Crop Years](../archive/parcels/crop-years.md). Task 05 also waits for [Management Units](../archive/parcels/management-units.md).*

## Goal

Every eligible place under the vertex cap has stats for crops, built, roads and rail, power, water works and dams, mines, and oil and gas, and tree loss per year, from one ledger. A place profile shows them.

## Design

- **Tally COGs.** For each sprout and year, one multi-band COG at 0.01° (40 × 40 sprout pixels). Each band sums a value in km² (valid, crops, built, roads by class, and one band per threat sprout). The cells line up with the sprout grid, so a cell's sum is exact. The values are stored as float32. Task 03 compared 0.01°, 0.02° and 0.05°, and the user chose 0.01° on 19 December 2026: it has the smallest rim and the fastest counts. Its tallies are about 8 GB worldwide.
- **Columns.** Every sprout in the catalog: cropland for each year 2015–2024, Buildings sprout v2, roads and railways, power lines and power sites, dams and water works, mines, pipelines and oil and gas sites, and Hansen tree loss. Each threat sprout keeps its kinds as separate bands, so the pressure sandbox can weight them apart.
- **Buildings sprout v2.** The approved speckle rule ([buildings/README.md](https://github.com/marynvdl/naturewatch-analysis/blob/main/buildings/README.md), "Google speckle, resumed": floor 0.012 and seed 0.15 within 2 km, Google cells only) applied to sprout v1. Stats, Tiles and Pressure then read one cleaned layer.
- **Hansen tree loss.** It is on the same 0.00025° grid. One band per loss year, with the `treecover2000` threshold in the method summary. Release GFC-2025-v1.13 (loss 2001–2025) is copied unchanged as a seed. The user chose a copy over reading in place, and a threshold of 10% cover in 2000 (task 02). The credit and the publisher's caveat (mapped loss, not an area estimate) go with the numbers.
- **Covers.** For each boundary version, the list of cells fully inside it (interior) and the cells it crosses (rim), stored as Parquet. It is computed once and serves every layer.
- **Stat = interior sum + rim pass.** The interior comes from the tally COGs. Rim cells are counted at full resolution with `area-weighted-spheroid-v1`. The result is exact, and its cost follows the perimeter, not the area. The sample checks it against the 22 October 2026 cropland run.
- **Reverse index.** From a cell to the boundaries whose cover touches it. A changed cell (a correction, a fix) gives the places to recount, not all places.
- **Corrections.** Cropland is counted with the corrections mask and snapshot from [Crop Years](../archive/parcels/crop-years.md), so a place's figures match the map. Mines is counted with every approved `mines` correction from the snapshot its recipe names (task 04): an `add` is a mine, a `remove` is not.
- **Reruns.** A new current boundary gets a cover and is counted in a sweep, started by hand, once it is `eligible`. `place_stats` stays append-only.
- **Earth Engine** only as a seed source for data that lives only there, exported onto the grid. It is not the counting engine.
- Carried over from Wayfinding: cut boundaries into 1° pieces first; size the job from the 941-place run (872 s on Batch).
- **The run applies the vertex cap.** Since Shaping Boundaries task 03b, eligible does not mean under the cap. A run selects by the latest `vertex_count` finding and records the cap in its `selection`.
- **`stat_run_issues`** is added with its first writer, the ledger run, so one place the run cannot use no longer fails the whole run.
- **Dominant pressure.** Pressures overlap, such as a road through cropland, so their shares cannot be stacked. A dominant-pressure sprout, one a year for 2015–2025 on the sprout grid, gives each pixel the first pressure in this order: built, mines, oil and gas sites, power sites, dams and reservoirs, roads, railways, power lines, pipelines, water works, cropland, tree loss since 2001, else none. The user chose the order on 22 December 2026. It becomes a ledger column with one band a class, so a place's classes sum to its valid area, and "none" is shown as Old-growth. It is not the weighted, smoothed pressure of [Pressure and Cores](pressure-and-cores.md).

## Deferred

- Lengths of lines and counts of points, such as km of roads or the number of wells. The ledger stores the area of the pixels they cross. Exact figures need the seed vectors clipped to each boundary (task 06).
- Summing a continent from its countries. The ledger already covers overlap.
- The heavy boundaries over the vertex cap. They get a run of their own, priced and approved first.
- A scheduled sweep. Sweeps are started by hand until the corrections queue needs more.
- Stats on the places list and in the filter charts beyond cropland. A list stat reads a materialized copy, one row a place, refreshed by the load, as `place_crops_percent` does (task 05): read through `place_stats_preferred` for every place, one stat took 69 s.
- Reading Hansen more cheaply in the next run. Task 05 read 1,477 GiB from the `EU` bucket (about $29.5 at $0.02 a GiB), mostly Hansen's 1° bands read again and again. Price a run from the pilot's measured bytes read, and consider a copy of Hansen in `europe-west1` or tiles shaped for windows.
- Warming the list after a load. Refreshing `place_crops_percent` reads about 800 MB, and the first list call after it went past the anonymous 3 s limit (task 05). The load could run one list call after the refresh.
- Rebuilding the dominant pressure with a second land mask. It takes Old-growth and water from Hansen's datamask, which is no data over the high Arctic and remote oceanic islands (the Azores, Greenland, most Pacific islands, the sub-Antarctic). There only the pixels with a pressure were counted, so Intact read about 0% and roads 86% of the Azores ecoregion. Since task 10, where the classes cover less than 90% of a place's area (107 places), Intact is the area less the pressures: a stand-in that counts sea inside the boundary as Intact. A rebuild that falls back on another land mask where Hansen has no data, then a recount and reload (task 07 cost about $10.50), would give these places a true Intact and drop the stand-in. Tree loss stays unmapped there, since Hansen is its only source.
- The first list reads after the database has been quiet. On Micro (1 GB), after 30 idle minutes the first `place_filter_stats` call took 4.2 s and the next two ran past the anonymous 3 s limit before one succeeded in 1.9 s (task 10). Warm, every list read took 0.7–2.1 s. Small (2 GB, about $5 a month more) would keep more of the 8.7 GB database in memory; lighter list reads are the other way.
- Re-tallying the cells that a new cropland or mines corrections snapshot touches. The tallies of task 04 use the snapshots of 16 and 19 December 2026.
- Applying the mines corrections to the mines tiles. The tallies apply them; the map does not yet.
- Temporal built and roads. Built (2023) and the Overture layers (October 2026) are snapshots, so the dominant pressure carries them into every year from 2015 (task 07).
- Mines and dams footprints with years. The ledger's mines and dams columns are one snapshot. Their sparklines on the profile use the dominant-pressure classes, which count from each feature's year but only where it is the first pressure (task 08). A mines column from sprout v1's `since` and a dams column from sprout v4's `since` would give their full footprint each year.
- A weighted pressure score: the sum of a weight per dominant-pressure class times its share, with the weights in a small table, as a first proxy for intactness until the weighted, smoothed pressure of [Pressure and Cores](pressure-and-cores.md) replaces it. Task 10 filters by the Intact share alone, so nothing reads a score yet. Other class shares on the list wait for the same need.
- A reservoir filling over the years, such as Julius Nyerere. Global Surface Water's first flooded year per pixel (sampled in Dam Years task 01, `dams/gsw.py`) would give one dam record that grows year by year on the map, and a dams sprout v5 that counts each reservoir pixel from that year rather than the dam's year.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop` in naturewatch-app, or into `main` in naturewatch-analysis. Task files are written when a task starts.

- [x] [Task 01 — Buildings sprout v2](../archive/tasks/task-01-buildings-sprout-v2.md) — naturewatch-analysis
  - *Goal:* Apply the speckle rule to sprout v1 on a pilot window, check it against the tiles' rule and the sprout VRT, write the expected cost and stop for approval. After approval, write sprout v2 with its VRT and STAC files on Batch, and record the run cost.
- [x] [Task 02 — Hansen tree loss: source](../archive/tasks/task-02-hansen-loss-source.md) — naturewatch-analysis
  - *Goal:* Record the release, licence, and read and egress terms of the Hansen Global Forest Change tiles. Choose with the user between reading them in place and copying them once as a seed, price both, and add the recipe. Copy only after approval.
- [x] [Task 03 — Ledger sample](../archive/tasks/task-03-ledger-sample.md) — naturewatch-analysis
  - *Goal:* On the laptop, build tally cells, covers, and the rim pass for every column over a few windows with known places. Check the cropland numbers against the 22 October 2026 run, and the rest against a full-resolution count. Settle the cell size, write the expected global cost of tallies, covers, and the run, and stop for approval.
- [x] [Task 04 — Tally COGs](../archive/tasks/task-04-tally-cogs.md) — naturewatch-analysis
  - *Goal:* After approval, write the tally COGs for every column on Batch. Check the pilot against the sprouts before the full run. Record the run cost.
- [x] [Task 05 — Covers and the first ledger run](../archive/tasks/task-05-ledger-run.md) — both repos
  - *Goal:* An app migration registers the stats, sprouts, and method, and adds `stat_run_issues`. The analysis job writes covers and the reverse index for every eligible boundary under the cap, then the `place_stats` rows and selections in one run. Run on the hosted database and Batch after approval, and record the cost.
- [x] [Task 06 — Stats on the place profile](../archive/tasks/task-06-stats-on-place-profile.md) — naturewatch-app
  - *Goal:* The Landscape tab of the place profile shows every ledger stat from `place_stats_preferred`: area and share for each pressure with its kinds, a chart for each type with years, sparklines, and one list of sources. Update `docs/user/` and `docs/blueprint.md`. Run the tests and a browser check.
- [x] [Task 07 — Dominant pressure](../archive/tasks/task-07-dominant-pressure.md) — naturewatch-analysis, with an app migration
  - *Goal:* On sample windows, build the dominant-pressure sprout for 2015–2025 in the order of the Design, and check it against the sprouts. Write the expected cost and stop for approval. Then build it, tally it and count it as a ledger column on Batch, register its stats, load it, and record the cost.
- [x] [Task 08 — Pressure share on the profile](../archive/tasks/task-08-pressure-share.md) — naturewatch-app
  - *Goal:* The profile's chart gets a first button, All: a 100% stacked bar a year, 2015–2025, of every dominant pressure with the remainder as Old-growth, and an Old-growth sparkline. A year a class carries from a snapshot has its own shading and says "Carried from <year>", as cropland 2025 does. Tree loss on the chart is cumulative, each bar the loss since 2001, as in the dominant pressure.
- [x] [Task 09 — Design of the stats](../archive/tasks/task-09-stats-design.md) — naturewatch-app
  - *Goal:* A careful design of how the profile shows the ledger and dominant-pressure stats, with the user, then the change and a browser check.
- [x] [Task 10 — Filter places by pressure](../archive/tasks/task-10-pressure-filter.md) — both repos
  - *Goal:* One materialized row a place with its Intact share in the latest year, refreshed by the dominant-pressure load, and an Intact range and sorts on the places list for every type, such as Intact at least 80%. The cards on the list show the place's Intact ring, as the profile does (task 08).

## Done when

Every eligible place under the vertex cap has one ledger run of stats for every column, the dominant pressure included, and its profile shows them. Each stat names its sprout and method. The sample was approved before the global runs, and the costs are in the step READMEs in naturewatch-analysis. The tests pass. No production deploy.
