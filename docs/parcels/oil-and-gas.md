# Parcel: Oil and Gas

The fourth [Threat Layers](threat-layers.md) parcel. One Oil and gas layer in the Pressures group shows pipelines, wells, and facilities such as compressor stations, processing plants, refineries, and LNG terminals.

*Started 27 November 2026 as notes. Defined 7 December 2026, after [Mines](../archive/parcels/mines.md).*

## Goal

A person can turn on Oil and gas and see pipelines, wells, and facilities. Clicking a pipeline shows its name, what it carries, its status, owner, and start year, where the data records them. Clicking a well or facility shows its kind and what the source records about it. The layer names its sources, releases, and attribution.

Each kind of pressure has its own sprout, so the ledger and the pressure sandbox can weight a pipeline corridor apart from a well field.

## Sources

Task 01 compares the pipeline sources and chooses one or a union.

- **Global Energy Monitor, Global Oil Infrastructure Tracker and Global Gas Infrastructure Tracker** (CC BY 4.0): long-distance pipelines project by project, with name, fuel, status (proposed, under construction, operating, retired), owner, parent company, start year, and a route accuracy per line. The gas tracker also holds LNG terminals. It is updated quarterly. The data is downloaded through a form, so the user downloads it and task 01 records the release.
- **OGIM v2.7** (Environmental Defense Fund and MethaneSAT, Zenodo, 28 March 2025, CC BY 4.0): about 6.7 million features, among them 4.5 million wells and 1.2 million km of pipelines, with compressor stations, processing plants, refineries, LNG terminals, 2021 flaring detections, and field and licence-block polygons. Earth Engine still has v2.5.1, so the seed comes from Zenodo. Attributes vary by government source. Task 01 reads the schema from the Zenodo record.
- **Overture `base/infrastructure`** (OpenStreetMap, ODbL), release `2026-10-21.0`, read from the Energy seed at `gs://nature-watch-bucket/seeds/infrastructure/overture/2026-10-21.0/`: pipelines tagged for oil or gas, and any oil and gas sites the theme holds. Water left out untagged pipelines, so task 01 also counts how many untagged pipelines are likely oil or gas.

## Design

The shared design is in [Threat Layers](threat-layers.md#shared-design). For Oil and Gas:

- **Sprouts.** Probably `pipelines`, the cells a pipeline touches, and `oil-gas-sites`, the cells a well or facility falls in or a site polygon covers, with a `kind` band. Task 01 sets the names and band layout.
- **Tiles.** Vector PMTiles, since pipelines and facilities carry attributes worth a click. Wells are dense in some basins, so task 01 sets the zooms and the low-zoom display, such as dots or a raster share zoomed out.
- **Map.** A new `oil-and-gas` entry, `published` in the Pressures group, with an info card for the sources, a feature card, and a `corrections` block.

## Open questions

Task 01 answers these from the sample and stops for the user to choose.

- One pipeline source, or their union. Where two sources draw the same pipeline, which line wins.
- Whether proposed and under-construction pipelines are shown, and how they look beside operating ones. Whether they count in the sprout.
- Whether pipeline routes are accurate enough at 28 m, or need a buffer, given GEM's route accuracy field.
- Which OGIM categories join the layer, and whether fields and licence blocks are shown.
- Whether OGIM's well coverage outside countries with open government data is good enough, or wells are shown only where it is.
- Whether the map shows years, from GEM's start years and any OGIM dates.

## Deferred

- **Pressure weights for oil and gas.** They are set in the sandbox in [Pressure and Cores](pressure-and-cores.md).
- **Flaring and methane** beyond OGIM's 2021 flaring points, if the sandbox shows a need.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop` in naturewatch-app, or into `main` in naturewatch-analysis. Task files are written when a task starts.

- [ ] [Task 01 — Oil and gas: recipe and sample](../tasks/task-01-oil-and-gas-recipe-and-sample.md) — naturewatch-analysis
  - *Goal:* The user downloads the two Global Energy Monitor trackers. Download OGIM v2.7 and record the releases, licences, fields, and sizes. Count the Overture pipelines by substance. On the laptop, build a seed, sprout, and tile sample for two windows, such as the Niger Delta and the Permian Basin or Alberta. Compare the pipeline sources there against imagery, and OGIM wells against imagery and any national data. Add the recipe, answer the open questions with the user, write the expected global cost and stop for approval.
- [ ] Task 02 — Oil and gas: seed and sprouts — naturewatch-analysis
  - *Goal:* After approval, write the seed and the sprouts with their VRTs and STAC files, as task 01 prices them. Check the pilot against the sprout VRT before the full run. Record the run cost.
- [ ] Task 03 — Oil and gas: tiles — naturewatch-analysis
  - *Goal:* After approval, build the archive, verify it, upload it with the immutable cache header, and record the run cost.
- [ ] Task 04 — Oil and gas on the map — naturewatch-app
  - *Goal:* Add the layer to `layers.json` with its info card, feature card, and `corrections` block. Update `docs/user/data.md` and `docs/blueprint.md`. Run the catalog tests and a browser check.

## Done when

A person can turn on Oil and gas and see pipelines, wells, and facilities, and click one to see what the sources record. The layer names its sources and attribution. The sprouts have their STAC files for the ledger. The sample was approved before the global runs. Costs are in the step READMEs in naturewatch-analysis. The catalog tests pass. No production deploy.
