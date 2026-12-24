# Task 08 — Pressure share on the profile

Parcel: [Stats Ledger](../../parcels/stats-ledger.md).

Repository: naturewatch-app. Branch `feat/task-08-pressure-share` from `develop`, and open one pull request into `develop`. Task 07 merged in #567.

## Goal

The Landscape tab's chart gets a first button, All: the dominant pressure of the place for each year from 2015 to 2025, with Old-growth. A carried year is marked. Tree loss is cumulative. Figures are in hectares. Rows with nothing are hidden, the sources open from a button, and only the tab's content scrolls.

## Facts already stored

From the code and the hosted database, on 23 December 2026:

- **The rows.** `place_stats_preferred` holds `dominant_<class>_area` in km² for 2015–2025, for the classes `built`, `mines`, `oil_gas_sites`, `power_sites`, `dams`, `roads`, `railways`, `power_lines`, `pipelines`, `water_works`, `cropland`, `tree_loss`, `water` and `none` (Old-growth). Zero rows are left out. For a counted place, a missing class and year is 0 (migration `20261223120000_dominant_pressure.sql`). `loadPlaceStats()` already reads them with every other row of the place.
- **Kruger National Park** (`9772a028-…`), 2025: Old-growth 18,861 km², roads 257, tree loss 12.6, cropland 10.9, water 9.8, dams 8.5, power lines 5.1, railways 2.6, mines 2.0, built 1.7, pipelines 0.3, water works 0.3, power sites 0.03. That makes Old-growth 98.3% of the counted ground.
- **Data years** (recipe `pressure-2015-2025-v1.yaml` in naturewatch-analysis): cropland Y up to 2024, then 2024; built 2023; roads, railways, power lines, power sites and water works 2026 (Overture, 21 October 2026); mines, oil and gas sites, pipelines and dams count from their own year, so they are not carried; tree loss 2001 to Y.
- **The map's colours** (`catalog/layers.json`): built `#070707`, tree loss `#D487A4`, mines `#9c3d26`, cropland `#e59139`, transport `#2f2f2f`, energy `#7a4a1e`, oil and gas `#3e5566`, dams `#3182bd`.
- **The tab** (`PlaceLandscape.vue`, `PlaceStatsChart.vue`, `PlaceSparkline.vue`, model in `src/places/stats.ts`) shows a chart with Crops and Tree loss buttons, sections in the map's Pressures order with "None mapped" rows, figures in km², and the sources list always open. The Landscape tab is not in the profile's `is-list-tab` rule, so the whole card scrolls.
- **The app** has no chart library. The charts are Vue templates drawing SVG and HTML.

## Decided

The user chose these on 23 December 2026:

- **All scale.** A toggle between *Whole place* (a 100% stacked bar a year, with Old-growth and water) and *Pressures only* (the pressures stacked on an axis that fits the largest year, in % of the place). The default is Whole place.
- **Segments.** The 12 pressure classes are summed into the map's 8 Pressures sections, in each section's map colour: Built, Tree loss, Mines, Crops, Transport (roads, railways), Energy (power sites, power lines), Oil and gas (sites, pipelines), Dams (dams, water works). Built and Transport get two greys that can be told apart. The hover lists the classes within each section.
- **Mines and dams over time.** Their rows keep the ledger total. Their sparkline uses the dominant-pressure area for each year, and its hover says that this is the ground where they are the first pressure. Footprint columns with years are added to the parcel's Deferred section.
- **No chart library.** The charts stay plain Vue SVG/HTML. The bar and sparkline maths share one small helper.

After the first preview, the user chose these on 23 December 2026:

- **Views.** Two buttons, *All* (the whole place) and *Pressures only*. The pressure buttons, Crops and Tree loss, show only in Pressures only: pressing one shows it alone, and pressing it again shows the pressures together. The chart does not move when a button is pressed.
- **Old-growth** sparkline under the chart. **Roads** without their kinds. Short sparkline labels.
- **Sources and method** in a panel from a small info button at the bottom right of the tab.

## Do this

1. **The model**, in `src/places/stats.ts`:
   - `dominant` series: for each year 2015–2025, the km² of each section (classes summed), water, Old-growth, and their total. A class missing in a year is 0, but only when the place has dominant rows. The share is of that total.
   - Carried years from a fixed table `CLASS_DATA_YEAR`, citing the recipe. A section-year is carried when every class in it that has area is carried. The hover names the data year of each carried class.
   - Tree loss's chart and sparkline become cumulative: each year is the loss from 2001 to that year. The row total stays the sum for 2001–2025.
   - The mines and dams rows get a `series` from `dominant_mines_area` and `dominant_dams_area`, with a flag the sparkline's label reads.
   - Themes, kinds and sections with nothing are left out. Drop "None mapped", and drop a chart button whose years are all 0.
   - Hectares: every figure on the tab is in ha (km² × 100), with thousands separators and no decimals from 10 ha up (`< 0.1 ha`, then one decimal below 10). `formatStatKm2` becomes `formatStatHa`.
2. **The All chart**, in `PlaceStatsChart.vue`. All is the first button when the place has dominant rows. It has a two-way toggle, *Whole place* and *Pressures only*, in the panel style, with Whole place the default.
   - Whole place stacks the sections from the bottom in the map's Pressures order, with Dams before Oil and gas so that Energy and Oil and gas are not neighbours (they failed the dataviz validator side by side), then water and Old-growth. Old-growth is a pale green and water a pale blue-grey.
   - Pressures only stacks the sections alone. The axis top is the largest year's pressure share, rounded up, labelled in % of the place.
   - Carried segments take the existing hatched shading. The hover shows the year, then each section's ha and share with its classes, and "Carried from <year>" where carried.
   - An Old-growth sparkline with its latest share sits beside the chart's title row.
3. **The zero line.** In every chart and sparkline, a year that is 0 draws a thin line of the series' colour at the baseline, so the chart does not look empty.
4. **Sources.** The sources and method list is closed by default, behind a "Sources and method" button at the foot of the tab (reka-ui `Collapsible`), with `aria-expanded`. The note on lines and points moves inside it.
5. **Scrolling.** Landscape joins the profile's `is-list-tab` rule, so the header and tabs stay put on a wide screen and only the tab's content scrolls, as on Related, Photos and Status.
6. **Tests.** Vitest for the model: the dominant series and its 0-fill, the section sums, carried flags, cumulative tree loss, hidden empty themes, the mines and dams series, and ha formatting. Also test the chart: All first, the default toggle, the axis in Pressures only, the carried label in the hover, and the zero line. Run the catalog suite, `npm run type-check` and `npm run lint`.
7. **Docs.** `docs/user/using-the-map.md`: the All button, its toggle and hover, the Sources button. `docs/user/data.md`: what the dominant pressure is, its order, Old-growth and water, carried years, cumulative tree loss, and figures in ha. `docs/blueprint.md`: the profile reads the `dominant_*` rows with the rest. In the parcel's Deferred section: mines and dams footprint columns with years.
8. **Browser check** on `localhost:5173` against the hosted database, wide and narrow: Kruger, a farmed place, and a small place. Check All with both toggles, the hover, the carried shading, the zero line, cumulative tree loss, the hidden empty rows, the Sources button, and that only the content scrolls on a wide screen. Report any console errors.

**After the second preview, the user chose these on 23 December 2026:**

- **Intact.** Old-growth is renamed Intact and holds open water, so the bar still sums to the whole place.
- **Order.** The parts stack by size, the most ground over 2015–2025 at the bottom, the same in every year and in the legend. Colours stay with their part.
- **Legend as the filter.** One row of chips with the map's icon and no amounts. Under Pressures only a pressure's chip draws it alone. The separate pressure buttons and the Crops and Tree loss bar charts go; those charts stay only for a place with no dominant-pressure rows. A table button swaps the chart for a table of years by parts, in ha and %.
- **Rows.** No group headers. A row with a line shows its first year's area before it and its latest year's area and share after it; the timeline's year is a dot. The Intact row comes first, without its share.
- **Intact ring.** A ring by the place's name gives Intact's share in 2025. The list's cards get it in task 10, from that task's one row a place.

**After the third preview, the user chose these on 23 December 2026:**

- **No table.** It was too busy.
- **Order.** Intact first, then the pressures by size, in the stack, the legend, the hover and the rows.
- **Legend.** Every chip is a button in both views: it draws its part alone on a fitted axis. Intact is not a chip under Pressures only.
- **Rows.** One grid for the list, with column heads First, Latest and Share. A line has a dot at each end, and its hover gives the year and area. Labels carry no years, and one name is used throughout: Tree loss, Cropland.

**After the fourth preview, the user chose these on 24 December 2026:** lighter hatching; no shares in the rows or the chart's hover, which give hectares; a heavier rule under Intact; legend chips that dim at once, without a fade.

## Do not

- Do not add a chart library, a migration or a new stat.
- Do not change the ledger or dominant-pressure rows, or count anything.
- Do not show the same figure twice on the tab. The chart's values are in its hover.
- Do not start task 09's wider design, or task 10's filter.
- Do not deploy to production.

## Done when

- The Landscape tab shows the All chart, with both toggles, as above. Tree loss is cumulative, figures are in ha, empty rows are hidden, the sources open from a button, and only the content scrolls on a wide screen.
- The tests pass, and the browser check shows what step 8 lists.
- The user docs, the blueprint and the parcel's Deferred section are updated.
- The task is archived on this branch.

## How to work

- Serve the preview on `localhost:5173`. The Mapbox token and the tiles only allow that origin.
- Read the `dataviz` skill before changing the charts.
