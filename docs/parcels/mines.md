# Parcel: Mines

The third [Threat Layers](threat-layers.md) parcel. One Mines layer in the Pressures group shows the land that mines and quarries have dug, dumped on or built over: pits, waste rock dumps, tailings dams, leach pads and plant. It replaces the Mines placeholder, which is in `layers.json` as `coming-soon` with Stamen watercolor tiles ([data.md](../user/data.md)).

*Started 27 November 2026 as notes. Defined 5 December 2026, after [Water](../archive/parcels/water.md).*

## Goal

A person can turn on Mines and see mine and quarry footprints at every zoom. Clicking a footprint shows what the data records about it, such as its kind, name, commodity or source. The layer names its sources, releases and attribution.

The footprints have a `mines` sprout, so the ledger and the pressure sandbox read mined land as its own kind of pressure.

## Sources

Task 01 compares these and chooses one or a union.

- **Maus et al. 2022, Global-scale mining polygons version 2** (PANGAEA, CC BY-SA 4.0): 44,929 polygons, 101,583 km², large-scale and artisanal mining, mapped within 10 km of the S&P mine coordinates. Its attributes are country and area. Share-alike applies to a sprout or tiles made from it.
- **Tang and Werner 2023, Global mining footprint** (Zenodo): 74,548 polygons, about 66,000 km², from high-resolution imagery. Task 01 records its licence and attributes.
- **Xu et al. 2026, Global surface mining and land reclamation 1985–2022** (ESSD, Zenodo): 74,726 polygons, 82,552 km², the outer envelope of mining over the period, with a time series of mining and reclamation. Task 01 records its licence and fields. About half its polygons have an undefined type.
- **Overture `base/land_use`** (OpenStreetMap, ODbL), the roads release `2026-10-21.0`: quarries and mine sites, with name, operator and the resource where tagged. The satellite datasets centre on metal and coal mines, so quarries for sand, gravel and stone come mostly from here.

## Design

The shared design is in [Threat Layers](threat-layers.md#shared-design). For Mines:

- **Sprout.** `mines`: the cells inside a footprint. If the sources are combined, a band records which sources cover each cell, so the sandbox and later corrections can tell them apart.
- **Tiles.** Vector PMTiles if the footprints carry attributes worth a click, otherwise a raster in the roads share design. Task 01 chooses after the sample, and sets the zooms and the low-zoom display.
- **Map.** The `mines` entry keeps its id and title, and moves from `coming-soon` to `published` in the Pressures group, with an info card for the sources and a `corrections` block. Its placeholder `years` list goes, unless task 01 chooses years for the map.

## Open questions

Task 01 answers these from the sample and stops for the user to choose.

- One source, or their union. Where two sources draw the same mine, which outline wins.
- Whether OpenStreetMap quarries join the layer, and which land-use classes count.
- Whether the attributes are worth a feature card, and so vector or raster tiles.
- Whether a share-alike source is acceptable for the sprout and the tiles.
- Whether the map shows mines by year. The placeholder already lists years. If Xu et al. is used and its years hold up in the sample against imagery, the layer gets a year selector in this parcel, from the first year each piece of land was mined and the year it was reclaimed. Either way, the seed keeps Xu's year fields.

## Deferred

- **Mined land by year in the ledger.** It waits for the [Stats Ledger](stats-ledger.md), even if the map shows years.
- **Commodity and owner points** from mine databases, if the footprints lack them and the sandbox shows a need.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop` in naturewatch-app, or into `main` in naturewatch-analysis. Task files are written when a task starts.

Transport's Batch runs share the 32-CPU quota. Before a Batch run here, check that no Transport job is running.

- [ ] Task 01 — Mines: recipe and sample — naturewatch-analysis
  - *Goal:* Download the three mine datasets and record their releases, licences, fields and sizes. Check Overture land use for quarry and mine classes and how often each occurs. On the laptop, build a seed, sprout and tile sample for two windows, such as Mpumalanga's coalfields and a copper belt or artisanal gold region. Compare the sources there against imagery, including Xu's years against older imagery. Add the `mines` recipe, answer the open questions with the user, write the expected global cost and stop for approval.
- [ ] Task 02 — Mines: seed and sprout — naturewatch-analysis
  - *Goal:* After approval, write the seed and the `mines` sprout with its VRT and STAC files, as task 01 prices it. Check the pilot against the sprout VRT before the full run. Record the run cost.
- [ ] Task 03 — Mines: tiles — naturewatch-analysis
  - *Goal:* After approval, build the archive, verify it, upload it with the immutable cache header, and record the run cost.
- [ ] Task 04 — Mines on the map — naturewatch-app
  - *Goal:* Replace the Mines placeholder in `layers.json` with the published layer, its info card, feature card if any, and `corrections` block. Update `docs/user/data.md` and `docs/blueprint.md`. Run the catalog tests and a browser check.

## Done when

A person can turn on Mines and see mine and quarry footprints, and the placeholder tiles are gone. The layer names its sources and attribution. The `mines` sprout has its STAC files for the ledger. The sample was approved before the global runs. Costs are in the step READMEs in naturewatch-analysis. The catalog tests pass. No production deploy.
