# Parcel: Mines

The third [Threat Layers](../../parcels/threat-layers.md) parcel. One Mines layer in the Pressures group shows the land that mines and quarries have dug, dumped on or built over: pits, waste rock dumps, tailings dams, leach pads and plant. It replaces the Mines placeholder, which is in `layers.json` as `coming-soon` with Stamen watercolor tiles ([data.md](../../user/data.md)).

*Started 27 November 2026 as notes. Defined 5 December 2026, after [Water](water.md).*

## Goal

A person can turn on Mines and see mine and quarry footprints at every zoom, and choose a year to see the mines there were then. Clicking a footprint shows what the data records about it, such as its kind, name, resource and source. The layer names its sources, releases and attribution.

The footprints have a `mines` sprout, so the ledger and the pressure sandbox read mined land as its own kind of pressure.

## Sources

Chosen by the user on 5 December 2026, after task 01 compared four sources in two windows. The comparison is in `mines/README.md` in naturewatch-analysis.

- **Tang and Werner 2023, Global mining footprint** (Zenodo, CC BY 4.0): 74,548 polygons, 65,588 km². The tightest outlines, around pits, dumps and plant. No attributes.
- **Xu et al. 2026, Global surface mining and land reclamation 1985–2022**, version 3 (Zenodo, CC BY 4.0): 74,726 polygons, 82,528 km². Close to the union of Maus and Tang, less stable green land, with damaged and reclaimed area per polygon for each year. It draws whole concessions at some mines and leaves out some working ones.
- **Overture `base/land_use`** (OpenStreetMap, ODbL), release `2026-10-21.0`: every quarry and landfill polygon. Quarries hold open pits too. Landfills are grouped as mine waste, power-station ash or other landfill, from `landfill:waste` and the name. It is the only current source: new mines near Kolwezi and working coal pits near eMalahleni are in no satellite dataset.

Maus et al. 2022 (CC BY-SA 4.0) is left out. Beyond the others it adds mostly concession outlines, and its share-alike licence would sit beside ODbL in one sprout.

## Design

The shared design is in [Threat Layers](../../parcels/threat-layers.md#shared-design). For Mines, approved by the user on 5 December 2026 after the sample:

- **Seed.** One row per footprint: source, kind (mine, quarry, mine waste, ash, landfill), name, operator, resource, first year and area.
- **Years.** A Xu polygon's first year is the first period that holds 10% of its damaged area; 1985–1990, 1991–1995 and 1996–2000 count as 1990, 1995 and 2000. A Tang or OpenStreetMap footprint takes the earliest year of the Xu polygons it meets. A footprint with no year is shown in every year. The years are per polygon, so the map shows when a mine appeared, not how it grew.
- **Sprout.** `mines`, two bands: `sources`, a bit per source covering the cell, so the sandbox can weight cells only Xu draws apart; and `since`, the earliest year.
- **Tiles.** One vector archive, `mines.pmtiles`, zooms 2–13. Overlapping footprints are merged, as the sprout marks each cell once (chosen by the user on 6 December 2026). Each mine is a dot to zoom 7, then its merged outline, split into parts by year and kind. Every part carries its sources, kind and year for the year filter. A card from zoom 10 shows the names, operators and resources recorded, and the merged area.
- **Map.** The `mines` entry keeps its id and title, and moves from `coming-soon` to `published` in the Pressures group, with an info card for the sources, a feature card, a `corrections` block and a year selector.

## Deferred

- **Mined land by year in the ledger.** It waits for the [Stats Ledger](../../parcels/stats-ledger.md).
- **Reclaimed land.** Xu records reclaimed area per polygon and year, but not where in the polygon, and OpenStreetMap maps some pits as rehabilitated. Neither is used yet.
- **Commodity and owner points** from mine databases, since no footprint source records a commodity, if the sandbox shows a need.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop` in naturewatch-app, or into `main` in naturewatch-analysis. Task files are written when a task starts.

Transport's Batch runs share the 32-CPU quota. Before a Batch run here, check that no Transport job is running.

- [x] [Task 01 — Mines: recipe and sample](../tasks/task-01-mines-recipe-and-sample.md) — naturewatch-analysis
  - *Goal:* Download the three mine datasets and record their releases, licences, fields and sizes. Check Overture land use for quarry and mine classes and how often each occurs. On the laptop, build a seed, sprout and tile sample for two windows, such as Mpumalanga's coalfields and a copper belt or artisanal gold region. Compare the sources there against imagery, including Xu's years against older imagery. Add the `mines` recipe, answer the open questions with the user, write the expected global cost and stop for approval.
- [x] [Task 02 — Mines: seed and sprout](../tasks/task-02-mines-seed-and-sprout.md) — naturewatch-analysis
  - *Goal:* After approval, write the seed and the `mines` sprout with its VRT and STAC files, as task 01 prices it. Check the pilot against the sprout VRT before the full run. Record the run cost.
- [x] [Task 03 — Mines: tiles](../tasks/task-03-mines-tiles.md) — naturewatch-analysis
  - *Goal:* After approval, build the archive on the laptop or Batch as task 01 prices it, verify it, upload it with the immutable cache header, and record the run cost.
- [x] [Task 04 — Mines on the map](../tasks/task-04-mines-on-the-map.md) — naturewatch-app
  - *Goal:* Replace the Mines placeholder in `layers.json` with the published layer, its info card, feature card, `corrections` block and year selector. Update `docs/user/data.md` and `docs/blueprint.md`. Run the catalog tests and a browser check.

## Done when

A person can turn on Mines and see mine and quarry footprints, by year, and the placeholder tiles are gone. The layer names its sources and attribution. The `mines` sprout has its STAC files for the ledger. The sample was approved before the global runs. Costs are in the step READMEs in naturewatch-analysis. The catalog tests pass. No production deploy.
