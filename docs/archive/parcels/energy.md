# Parcel: Energy

Archived 2 December 2026. The Energy layer reads `gs://nature-watch-tiles/energy/2026-10/v1/power-lines.pmtiles` and `power-sites.pmtiles`, with lines in brown and sites in few hues told apart by shade.

The first [Threat Layers](../../parcels/threat-layers.md) parcel. One Energy layer in the Pressures group shows power lines, power plants, and solar and wind farms. Solar and wind farms are large fenced footprints, often far from roads and crops, which matters most in dry places such as the Karoo.

*Defined 27 November 2026.*

## Goal

A person can turn on Energy and see power lines as a share zoomed out and by voltage class zoomed in. Power plants, solar and wind farms, and substations show as dots zoomed out and as shapes zoomed in. Clicking a site shows its name, operator, source, and output where the data records them. The layer names its sources, release, and attribution.

Each kind has a sprout, so the ledger and the pressure sandbox read power lines and generation footprints separately.

## Sources

- **Overture `base/infrastructure`** (OpenStreetMap), release `2026-10-21.0`: power lines, plants, generators, and substations, with their `name`, `operator`, source, and output tags. The seed keeps every infrastructure subtype, so Water can reuse the read.

Task 01 compared Global Renewables Watch with OpenStreetMap and left it out: it missed real solar plants and turbines in both windows, and its data has no licence of its own.

## Design

The shared design is in [Threat Layers](../../parcels/threat-layers.md#shared-design). For Energy:

- **Sprouts.** `power-lines`, with the cells a line touches and its voltage class, and `power-sites`, with the cells inside a site and its source group. The group of a site with several sources is the dirtiest, so the sandbox can weight cleaner and dirtier power apart. A wind farm marks only its turbines' cells: its outline holds the land or sea between them, and offshore outlines were nearly half the global site cells in task 02.
- **Tiles.** Power lines raster, like Roads. Power sites vector: every site is a point to zoom 9, drawn as a dot, then its shape with the feature card. Only points within 4 screen px merge, summing a weight per group, `w_<group>`, that a later display can use.
- **Wind farms.** A wind farm outline keeps its card and true area, but weighs only the 1 ha floor; its turbines carry the rest.
- **Map.** One Energy toggle that draws both archives. The catalog entry is the power-lines raster with an optional `tiles.features` block for the power-sites archive. To zoom 9, power sites are dots of 2 px radius in their group's colour, with no outline. The user chose these on 30 November 2026 as the display for now. From zoom 10 they are shapes, also without outlines, and a click opens a card. On 2 December 2026 the user chose few hues told apart by shade: lines brown, fossil and nuclear sites in greys from coal black, hydro and wind in blues, solar in amber, and other, storage and substations in one light grey. The values are in `layers.json`.

The rules, encodings, and sample figures are in the two recipes and `energy/README.md` in naturewatch-analysis.

## Deferred

- **A better low-zoom display for power sites.** A heatmap of merged points popped on zoom-in, because a merged point sits on one of its sites and the others appear when it splits. Task 03 also tried a max-resampled vector grid of 4 px squares, which nests from zoom to zoom. A heatmap or sized dots can be drawn from `w_<group>` without new tiles. A grid needs a rebuild of the power-sites archive. The demos are in `energy/README.md` in naturewatch-analysis.
- **Global Renewables Watch** as a gap-fill for solar and wind where OpenStreetMap is thin, once its data licence is stated and it is checked in such a region.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop` in naturewatch-app, or into `main` in naturewatch-analysis. Task files are written when a task starts.

- [x] [Task 01 — Energy: recipes and sample](../tasks/task-01-energy-recipes-and-sample.md) — naturewatch-analysis
  - *Goal:* Add the `power-lines` and `power-sites` recipes: release, classes kept, sprout bands, tile encodings, and the attributes kept. On the laptop, build a sample for windows such as the Karoo and one European region. Check them against imagery, compare solar and wind farms with Global Renewables Watch, and choose the top zooms. Write the expected global cost and stop for approval.
- [x] [Task 02 — Energy: global seed and sprouts](../tasks/task-02-energy-seed-and-sprouts.md) — naturewatch-analysis
  - *Goal:* After approval, write the global seed and both sprouts with their VRT and STAC files. Check the sample windows against task 01. Record the run cost.
- [x] [Task 03 — Energy: PMTiles](../tasks/task-03-energy-pmtiles.md) — naturewatch-analysis
  - *Goal:* After approval, build the raster and vector archives, verify them, upload them with the immutable cache header, and record the run cost.
- [x] [Task 04 — Energy on the map](../tasks/task-04-energy-on-the-map.md) — naturewatch-app
  - *Goal:* Add the Energy layer to `layers.json` with the feature card, and add its entries to `docs/user/data.md` and `docs/blueprint.md`. Run the catalog tests and a browser check.

## Done when

A person can turn on Energy and see power lines, plants, and solar and wind farms, and can click a plant or farm for its details. The layer names its sources and attribution. Both sprouts have their STAC files for the ledger. The sample was approved before the global runs. Costs are in the step READMEs in naturewatch-analysis. The catalog tests pass. No production deploy.
