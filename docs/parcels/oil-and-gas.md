# Parcel: Oil and Gas

The fourth [Threat Layers](threat-layers.md) parcel. One Oil and gas layer in the Pressures group shows pipelines, wells, and facilities such as compressor stations, processing plants, refineries, and LNG terminals.

*Started 27 November 2026 as notes. Defined 7 December 2026, after [Mines](../archive/parcels/mines.md).*

## Goal

A person can turn on Oil and gas and see pipelines, facilities and flares at every zoom and wells from zoom 9, and choose a year to see what there was then. Clicking a pipeline shows its name, what it carries, its status, owner, and start year, where the data records them. Clicking a well or facility shows its kind and what the source records about it. The layer names its sources, releases, and attribution.

Each kind of pressure has its own sprout, so the ledger and the pressure sandbox can weight a pipeline corridor apart from a well field.

## Sources

Chosen by the user on 8 December 2026, after task 01 compared them in the Niger Delta and the Permian Basin. The comparison is in `oil_gas/README.md` in naturewatch-analysis.

- **Global Energy Monitor, Global Oil Infrastructure Tracker (June 2026) and Global Gas Infrastructure Tracker (October 2026)** (CC BY 4.0): 6,534 long-distance pipeline segments with name, fuel, status, owner, parent, start year and route accuracy, and 1,273 LNG terminal units. The user downloads them through Global Energy Monitor's form.
- **OGIM v3.1** (Environmental Defense Fund and MethaneSAT, Zenodo, 24 November 2026, CC BY 4.0): pipelines, 4.5 million wells, facilities and flares. Its wells cover 27 countries, 94% of them in the United States and Canada. Its lines are good where governments publish them, such as Texas, and schematic elsewhere, such as Nigeria.
- **Overture `base/infrastructure`** (OpenStreetMap, ODbL), release `2026-10-21.0`, from the Energy seed: the truest routes where mapped. Most oil and gas pipelines carry no `substance` tag.

## Design

The shared design is in [Threat Layers](threat-layers.md#shared-design). The rules are in the recipes `pipelines-2026-10-v1` and `oil-gas-sites-2026-10-v1` in naturewatch-analysis. Approved by the user on 8 and 9 December 2026:

- **Pipelines.** The union of the three sources, the best route winning: where lines of different sources run side by side within 500 m, the OpenStreetMap line is kept, then GEM's accurate routes, then OGIM, then GEM's other routes, and a kept line takes GEM's attributes. Lines that only cross are kept. Untagged OpenStreetMap pipelines join within 5 km of an oil or gas feature. OGIM's gas distribution mains, water lines and CO₂ lines are left out. Built lines go into the sprout. Proposed lines are drawn dashed and stay out of it. Shelved, cancelled, retired and abandoned lines are left out.
- **Sites.** Every OGIM well, abandoned included, its facilities (tank batteries in, equipment out) and flares, and GEM's LNG terminals. Fields and licence blocks are not shown.
- **Sprouts.** `pipelines`: `sources`, a bit per source, and `since`. `oil-gas-sites`: `kind`, the first kind in the recipe's order in the cell, and `since`.
- **Years.** A year selector, as in Mines. A feature's year is its start, install, spud or first flaring year. Undated features show in every year.
- **Tiles.** One vector archive, `oil-gas.pmtiles`, zooms 2–13, layers `pipelines`, `sites` and `wells`, wells from zoom 9, the card from zoom 10.
- **Map.** A new `oil-and-gas` entry, `published` in the Pressures group, with an info card for the sources, a feature card, a `corrections` block and a year selector.

## Deferred

- **Pressure weights for oil and gas.** They are set in the sandbox in [Pressure and Cores](pressure-and-cores.md).
- **Flared volumes.** OGIM records each flare's yearly volume from 2012 to 2025. Only the first year is used.
- **OGIM's machine-learned well pads** in North Africa, and its equipment and production tables, if the sandbox shows a need.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop` in naturewatch-app, or into `main` in naturewatch-analysis. Task files are written when a task starts.

- [x] [Task 01 — Oil and gas: recipe and sample](../archive/tasks/task-01-oil-and-gas-recipe-and-sample.md) — naturewatch-analysis
  - *Goal:* The user downloads the two Global Energy Monitor trackers. Download OGIM v3.1 and record the releases, licences, fields, and sizes. Count the Overture pipelines by substance. On the laptop, build a seed, sprout, and tile sample for two windows, such as the Niger Delta and the Permian Basin or Alberta. Compare the pipeline sources there against imagery, and OGIM wells against imagery and any national data. Add the recipe, answer the open questions with the user, write the expected global cost and stop for approval.
- [x] [Task 02 — Oil and gas: seed and sprouts](../archive/tasks/task-02-oil-and-gas-seed-and-sprouts.md) — naturewatch-analysis
  - *Goal:* After approval, write the seed and the sprouts with their VRTs and STAC files, as task 01 prices them. Check the pilot against the sprout VRT before the full run. Record the run cost.
- [x] [Task 03 — Oil and gas: tiles](../archive/tasks/task-03-oil-and-gas-tiles.md) — naturewatch-analysis
  - *Goal:* After approval, build the archive, verify it, upload it with the immutable cache header, and record the run cost.
- [ ] [Task 04 — Oil and gas on the map](../tasks/task-04-oil-and-gas-on-the-map.md) — naturewatch-app
  - *Goal:* Add the layer to `layers.json` with its info card, feature card, and `corrections` block. Update `docs/user/data.md` and `docs/blueprint.md`. Run the catalog tests and a browser check.

## Done when

A person can turn on Oil and gas and see pipelines, wells, and facilities, and click one to see what the sources record. The layer names its sources and attribution. The sprouts have their STAC files for the ledger. The sample was approved before the global runs. Costs are in the step READMEs in naturewatch-analysis. The catalog tests pass. No production deploy.
