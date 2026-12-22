# Task 06 — Stats on the place profile

Parcel: [Stats Ledger](../../parcels/stats-ledger.md).

Repository: naturewatch-app. Branch `feat/task-06-stats-on-place-profile` from `develop`, and open one pull request into `develop`. Task 05 merged in #561.

## Goal

The Landscape tab of a place profile shows every ledger stat of the place: each pressure's area and share of the place, its kinds, a chart over the years for cropland and tree loss, and one list of sources and the method.

## Facts already stored

From the code and the hosted database, on 22 December 2026:

- **The stats** of a place are rows of `place_stats_preferred` (`stat_id`, `period_start`, `period_end`, `value`, `sprout_id`, `stat_method_id`), all in km², read by `place_id` through the index of task 05. A place has 87 stored bands and a derived `crops_percent` a year: `crops_area` and `crops_valid_area` for 2015–2024, `built_area` and `built_valid_area` (2023), `tree_loss_area` for 2001–2025, `mines_area`, `pipelines_area`, and one `<theme>_<kind>_area` a kind for roads (4), railways (3), power lines (4), power sites (10), water works (4), dams (2), and oil and gas sites (11). The themes other than cropland, buildings and tree loss are one snapshot each, the Overture release of 21 October 2026 or the dates of their sprout.
- **Lines and points** are counted as the area of the pixels they are drawn on (0.00025°, about 28 m), not as a length or a count (`stats.description`). Power sites burn a point as one pixel and a solar farm as its polygon.
- **Credits.** `sprouts` (`id`, `title`) and `sprout_sources` → `sources` (`title`, `publisher`) are readable by `anon`, and `stat_methods` names `area-weighted-ledger-v1`. Hansen's credit and its caveat, mapped loss and not an area estimate, go with its numbers (parcel, Design).
- **The profile** (`PlaceProfileComponent.vue`) reads `crops_area` and `crops_percent` for 2024 in `loadPilotPlace()` (`src/places/api.ts`), and its Landscape tab shows "Cropland, 2024" with area and share. Landscape is hidden in Edit mode.
- **The map's Pressures** buttons, in order: Built, Treeloss, Mines, Crops, Transport (roads, railways), Energy (power lines, power sites), Oil and gas (pipelines, oil and gas sites), Dams (dams, water works). Fire and Bare have no ledger column.
- **The timeline** runs 2015–2025, and its year is in `TimelineStore`.
- **The app** has no chart library.
- **Kruger National Park**, for scale: tracks 220 km², main roads 29 km², reservoirs 8 km², mines 2 km², built 1 km², oil and gas 0, tree loss 0.3–1.9 km² a year.

## Decided

The user chose these on 22 December 2026:

- **Figures:** km² and the share of the place for every theme. Lengths of lines and counts of points are deferred (parcel, Deferred).
- **Kinds:** a theme total, with its kinds that are not 0 below it. A theme with nothing reads "None mapped".
- **Years:** a bar chart with a button for each type that has years. Choosing a type shows all its years: Crops 2015–2025 and Tree loss 2001–2025. A year with no value takes the year before it, and its hover says so (Crops 2025 shows 2024). Each pressure row has a sparkline.
- **Credits:** one list at the foot of the tab.
- **The 100% stacked bar** of every pressure with the remainder as **Old-growth** waits for one dominant pressure per pixel (tasks 07 and 08). It joins the chart's buttons as the first one then.

## Do this

1. **The read.** Replace the 2024 cropland read in `loadPilotPlace()` with `loadPlaceStats(placeId)` in a new `src/places/stats.ts`: every `place_stats_preferred` row of the place, then the titles of the sprouts those rows name with their sources, in two calls at most. The Landscape tab loads it when it is first opened. Give it its own loading and error lines, as Related has.
2. **The model**, in `src/places/stats.ts`, without Vue: the sections in the map's Pressures order (Built, Treeloss, Mines, Crops, Transport, Energy, Oil and gas, Dams). Each section has its themes, and each theme its total, its share, its non-zero kinds and its series by year. The share uses `crops_valid_area` for cropland (the derived `crops_percent`), `built_valid_area` for built, and the place's area for the rest. Kind labels are plain words, such as "Track", "Extra-high", and "Bio and waste". Cropland's row shows the timeline's year, or 2024 past it. Tree loss shows its 2001–2025 total.
3. **The chart**, `PlaceStatsChart.vue`, in plain SVG and in the Landscape/Measure panel style: the type buttons, one bar a year in km², and the timeline's year marked. Hover or focus on a bar shows the year, km² and share, and "Carried from 2024" for a carried year. Bars are reachable by keyboard and have text for screen readers. Read the `dataviz` skill before writing it, and use the map's colour for each layer.
4. **The rows.** In the Landscape tab, one block a section under a `map-section` heading. A theme row shows its name, a sparkline where it has more than one year, its km² and its share. Its kinds follow, with their km². Under the sections, one line says that lines and points are counted as the ground of the ~28 m pixels they cross, not as a length or a count. A place with no ledger stats keeps the `CROPLAND_NOT_CALCULATED` style of note.
5. **Sources**, at the foot of the tab: each sprout's title and its sources once, the method `area-weighted-ledger-v1` in plain words, and Hansen's credit and caveat.
6. **Tests.** Vitest for the model (order, shares, kinds left out at 0, "None mapped", the carried year, the cropland year past 2024) and the chart (buttons, the marked year, the carried label). The catalog suite, `npm run type-check` and `npm run lint`.
7. **Timing.** Time the profile's stats read for Kruger and a small place as `anon` on the hosted database. Each should take under 300 ms.
8. **Docs.** `docs/user/data.md`: what the place stats are, their sources, that lines and points are counted as pixel area, and Hansen's caveat. `docs/user/using-the-map.md`: the Landscape tab, its chart buttons and hover. `docs/blueprint.md`: the profile reads every stat of a place from `place_stats_preferred`.
9. **Browser check** on `localhost:5173` against the hosted database, wide and narrow: Kruger and a small place. Check the chart, the buttons, the timeline mark, the hover, the sections and the sources. Report any console errors.

## Do not

- Do not draw the 100% stacked bar or an Old-growth share. Tasks 07 and 08 do that.
- Do not estimate lengths or counts from the pixel areas.
- Do not add stats to the places list or the filters.
- Do not add a chart library, a migration or a new stat.
- Do not show the same figure twice on the tab. The chart's values are in its hover; the rows hold the figures.
- Do not deploy to production.

## Done when

- The Landscape tab shows every ledger stat of a place as above, with its sources and method.
- The read meets the timing in step 7.
- The tests pass, and the browser check shows what step 9 lists.
- The user docs and the blueprint describe it.
- The task is archived on this branch.

## How to work

- Serve the preview on `localhost:5173`. The Mapbox token and the tiles only allow that origin.
- The Supabase MCP is read-only. Time the reads with `supabase db query --linked`, with `set role anon`.
