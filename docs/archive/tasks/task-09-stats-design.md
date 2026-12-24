# Task 09 — Design of the stats

Parcel: [Stats Ledger](../../parcels/stats-ledger.md).

Repository: naturewatch-app. Branch `feat/task-09-stats-design` from `develop`, and open one pull request into `develop`. Task 08 merged in #569.

## Goal

The Landscape tab reads well at both widths. The legend is lighter, the rows have room, and the sources and method panel holds only the essentials, with the method first. The design is chosen from mockups with the user before the app changes.

## Facts already stored

From the code and a browser check of Kruger National Park on `develop`, 24 December 2026:

- **The tab** (`PlaceLandscape.vue`, `PlaceStatsChart.vue`, `PlaceDominantChart.vue`, `PlaceSparkline.vue`, model in `src/places/stats.ts`, shared maths in `src/places/chartGeometry.ts`) shows the All and Pressures only buttons, the stacked bar for 2015–2025, a legend of chips, then the rows with First, a line, and Latest. An info button opens the Sources and method popover. The Intact ring beside the place's name (`PlaceIntactToken.vue`) gives Intact's share in 2025.
- **Legend.** Kruger's legend has 12 chips, Intact and 11 pressures, plus "Carried from another year". They take three lines on a wide screen.
- **Rows.** On a wide screen the chart and legend leave the rows a scroll box about four rows high, above the place's citation.
- **Narrow.** At 390 px with Places open, the profile sits under the Places list, and only the top of the chart is above the fold.
- **Sources and method.** The popover opens with a paragraph on lines and points and the dominant-pressure order. Next is one line per sprout with its sources. The "Dominant pressure 2015–2025" line repeats every source of the other lines. After that come the tree loss caveat, and last the method `area-weighted-ledger-v1` with its text.
- **Fixed:** the Overview tab and the header stay as they are.
- **Places on a phone.** `PlacesBarComponent.vue` and `MapComponent.vue` lay out Places and the profile. At 390 px with Places open, the profile sits under the full list. The All view keeps the whole place as its default, so a mostly intact place still shows a mostly green bar.

## Do this

1. **Mockups.** Make two or three static HTML mockups of the Landscape tab with Kruger's real figures, each shown at the profile's wide width and at 390 px. Publish them as one private artifact. They cover:
   - a lighter legend, such as fewer chips, or the rows acting as the legend;
   - more room for the rows, such as a shorter chart or one list without its own scroll box;
   - the narrow layout;
   - the sources and method panel: first the method, in plain words, saying how a figure is counted and what the dominant pressure is; then each source once; then the tree loss caveat.
   Stop, and record the user's choice in this file under "Decided".
2. **The change.** Build the chosen design in those components. Keep every control that stays in the design working, and use the Landscape and Measure panel style.
3. **Tests.** Update the Vitest tests of the tab and the model to match the new design, including one that checks each source appears once. Run the catalog suite, `npm run type-check`, and `npm run lint`.
4. **Docs.** Update `docs/user/using-the-map.md` wherever the controls change. Update `docs/user/data.md` only if the wording of the method moves there.
5. **Browser check** on `localhost:5173` against the hosted database, at wide and narrow sizes. Check Kruger, a farmed place, and a small place. Look at the legend, the rows, the narrow layout, and the sources panel, and report any console errors.

## Decided

The user chose these on 24 December 2026, from the [mockups](https://claude.ai/artifact/KBKoYrRVCY8FMxMRuf4iP4):

- **C, the chart stays put.** The toggle and the chart stay pinned at the top of the tab, and only the rows scroll under them. The chips go: each row is the key and the filter, and pressing one draws it alone in the chart. A row's kinds fold under it, closed by default.
- **Sources and method** as mockup Sources: first the method in plain words, with its id last and small. Then each source once, with the layers it feeds. The Dominant pressure line goes, and the tree loss caveat sits with its source.
- **Intact pills.** Intact's line carries its share in the first and the latest year, in small pills under its two ends that never overlap. The ring beside the name stays.
- **Phone.** On a narrow screen, opening a profile shrinks the Places list to its search bar, so the profile, and the tab's chart, sit higher on the screen.

After the interactive mockups, the user chose these on 24 December 2026 (option 1, "Shared axis, dotted lead-in"):

- **One time axis.** Every line sits on one axis from the earliest year of the place's lines (2001 with tree loss) to 2025, so tree loss is longer and a line from 2015 starts further right. A dotted lead-in in the line's colour joins the First figure to the start of its line, so the First and Latest columns stay aligned. The head of the line column labels the axis's first year, 2015 and 2025. No year is written under a figure; the hover gives the year and the value at each point.
- **Icons.** Each row shows its layer's map icon (`LayerIcon`) in the layer's colour, in place of the coloured block. Intact has a leaf.
- **Copy.** Right-clicking a figure, an Intact pill or a hover label copies the bare number, such as 1335, and a short message says so.
- **Intact colour.** Intact is `#a3ad8e` everywhere: the chart, its row, its pills and the ring.

After the first build, the user chose these on 24 December 2026:

- **Scrolling.** The chart does not scroll. On a wide screen only the table of rows scrolls, with its column heads, and nothing scrolls sideways. The heads carry no shadow, so they read as the table's.
- **Pills** sit under Intact's First and Latest figures, with a gap before the pressures.
- **Citation.** The place's citation ends the table and scrolls with it.
- **Copy** is a right-click menu with a Copy item. No hint text.

After the second build, the user chose these on 24 December 2026:

- **Categories.** The rows follow the Landscape panel's categories. A category with several layers (Transport, Energy, Oil and gas, Dams) is a row with its total, and its layers follow under it, such as Roads and Railways. Categories, and the layers within one, run largest area first, after Intact.
- **Reset.** Pressing All or Pressures only, the chosen one too, clears a pressed row.
- **Scrollbar** has room between it and the rows.
- **Method text.** The panel opens with the user's text, "How intactness statistics are currently calculated", with its caveats, then the sources, then the method's id.

After the third build, the user chose these on 24 December 2026:

- **Folding.** A category with several layers folds them away; they start closed.
- **Intact** has no heavier rule, only the gap.
- **Pressing.** A click anywhere in a category's rows presses it.
- **Names.** Category rows and the chart's hover use the Landscape panel's names, such as Treeloss and Crops.

## Do not

- Do not change the Overview tab, the header, or the Intact ring, apart from the Places list on a phone.
- Do not add a chart library, a migration, or a new stat, and do not change any stat rows.
- Do not show the same figure or source twice on the tab.
- Do not start task 10's filter.
- Do not deploy to production.

## Done when

- The Landscape tab shows the chosen design at both widths, and the sources panel puts the method first and lists each source once.
- The tests pass, and the browser check shows what step 5 lists.
- The user docs are updated.
- The task is archived on this branch.

## How to work

- Serve the preview on `localhost:5173`. The Mapbox token and the tiles only allow that origin.
- Read the `dataviz` skill before changing the charts.
- Open a place on the map from Places search. `/places/<id>` is the plain page, not the profile.
