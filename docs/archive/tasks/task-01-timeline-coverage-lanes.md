# Task 01 — Timeline coverage lanes

Parcel: [Timeline](../../parcels/timeline.md).

Repository: naturewatch-app. Branch `feat/task-01-timeline-coverage-lanes` from `develop`, and open one pull request into `develop`.

## Goal

- A button at the end of the timeline grows the timeline upward to show one lane per layer that is on. The timeline keeps today's height while the lanes are closed.
- A lane shows, for each year, whether the layer has data, shows an earlier year, or is not drawn, and whether its data starts before 2015.
- A badge on the button counts the layers that are on and have no data of their own in the selected year.
- Built, Roads and Energy show in every year, carrying their one year backwards, and their lanes say so.

## Facts already stored

From the code, on 23 December 2026:

- **The timeline** is `src/components/TimelineComponent.vue`: year, Play, a slider over `timelineRange` (2015–2025, `src/catalog/index.ts`) with a mark per year, and the jump-year button. `useTimelineStore` holds `activeYear` and `visible`. The timeline shows while any layer is on (`DrawerComponent.vue`).
- **Which year a layer draws** is `resolveLayerYear(available, selected, meaning)`. A missing year uses the latest earlier year. A `static` layer uses its latest year in every year. Otherwise a year before the first published year returns null, and `layerUrl()` gives `'None'`, so the map does not draw the layer.
- **Layers and their years**, from `layers.json`. Fire starts in 2016. Crops stops at 2024, so 2025 shows 2024. Built has only 2023, and Roads (Transport) and Energy have only 2025. They are the only `snapshot` layers, and `resolveLayerYear()` does not draw them before that year. Tree height has only 2020 and is static. Treeloss (`since` 2001), Mines (1990) and Oil and gas (1900) count from before 2015. `years.since` is in the catalog but not on `MapLayer`.
- **Feature layers** (Mines, Oil and gas, Dams) filter their features by `yearProperty` against the timeline year. Their `years_available` cover 2015–2025.
- **The settings card** in `DrawerComponent.vue` has a **Years** line, from `yearsCovered(item.years_available)`.
- **Icons** are drawn by `src/components/LayerIcon.vue` from the catalog's `display.icon`. Layer colours are `button_color`.
- **The docs disagree with the map on Built.** The Built row in `docs/user/using-the-map.md` says other timeline years still show 2023. The code does not draw Built before 2023.
- **The corrections form** starts on `resolveLayerYear()` for the timeline year, or the latest year when that is null (`defaultYear()` in `src/corrections/form.ts`).

## Decided

The user chose these on 23 December 2026, from the [mockup](https://claude.ai/artifact/ANbbBWWuNn333vTpKdphUh), variant G:

- **The timeline grows upward.** The lanes sit inside the timeline's own box, directly above the slider, with a thin rule between them. No separate panel, and no gap.
- **Closed by default.** A button after the jump-year button opens and closes the lanes, with a lines icon and `aria-pressed`.
- **The badge** on that button counts the layers that are on and are carried or not drawn in the selected year. It is hidden at zero.
- **A lane** per layer that is on, in Landscape order. On the left, the layer's icon in its colour and its title. On the right, aligned to the slider's year marks:
  - a 1px line in the layer's colour, solid for years with data and dashed for carried years, and no line for years it is not drawn;
  - a dot on every drawn year, filled for data and hollow for carried, and larger for the selected year;
  - a short fade off the left end when the data starts before 2015.
- **Hover** on a line or a dot says, for example, "Crops 2025 · carried from 2024", "Crops · data 2015–2024" or "Treeloss · data since 2001". A tap does the same on a touch screen.
- **Snapshot layers carry backwards.** The user chose this on 23 December 2026. Before its first year, a `snapshot` layer shows its first year, so Built, Roads and Energy are drawn in every year. Its lane is dashed with hollow dots before that year, as for a year carried forward, and the hover says "Built 2018 · carried back from 2023". The badge counts it.
- **The Years line leaves the settings card.** The lanes show it, and a screen shows each fact once.

**Changed during review**, by the user on 23 December 2026, after trying it locally:

- A solid line joins years with data and a dotted line leads to and from a carried year. There are no dashed lines.
- Only dots have hover text, and it drops the word "data", such as "Crops 2024", "Crops 2025 · carried forward from 2024" or "Treeloss 2015 · since 2001". It shows in one label above the timeline, which otherwise shows the year under the pointer.
- The lanes and the slider are one column for hover and clicks: a 3px line under the dots marks the year under the pointer, and a click anywhere in the column picks the nearest year. The finger cursor shows only there and on the buttons.
- Each lane's icon and name are on the left. The badge is grey.
- Marks, dots and lines sit on whole pixels, and the map takes a new year a frame after the slider has painted it.

## Do this

1. **Carry snapshots backwards.** In `resolveLayerYear()`, a `snapshot` layer before its first year returns its first year. Update its doc comment.
2. **Coverage helper** in `src/catalog/index.ts`, beside `resolveLayerYear()`: `layerCoverage(layer, years)` returns, for each year, `data`, `carried` with the year it carries from, or `none`, using `resolveLayerYear()`. The lane reads `since` from the layer. A carried year later than the year it shows reads "carried back". Add `years_since` to `MapLayer` and fill it in `buildMapLayers()`.
3. **Lanes** in `TimelineComponent.vue`, or a child component beside it: the button, the badge and the lanes as above. The lanes follow the selected year while dragging and while Play runs. Each lane has an accessible summary, such as "Crops: data 2015 to 2024, 2025 carried from 2024".
4. **Settings card.** Remove the Years line and `yearsCovered()` from `DrawerComponent.vue`.
5. **Tests.**
   - Vitest for `resolveLayerYear()`: a snapshot layer before, at and after its year, and an annual layer before its first year still null.
   - Vitest for `layerCoverage()`: Crops (carried 2025), Fire (none in 2015), Built (carried back before 2023, carried after), Tree height (carried on both sides), Treeloss (`since`).
   - Vitest for the timeline: the button, the badge count at 2025 and 2016, and the lanes for the layers that are on.
   - The catalog suite (`npx vitest run src/catalog`), `npm run type-check` and `npm run lint`.
6. **Docs.** In `docs/user/using-the-map.md`: the lanes, the badge and the hover text; the Years line gone from the settings card; and, beside the static case, that Built, Roads and Energy show their one year in every earlier year. The Built row then matches the map.
7. **Browser check** on `localhost:5173`, wide and narrow, with Crops, Built and Treeloss on: the badge reads 2 at 2025 and 1 at 2018, Built is drawn at 2018, the lanes open upward inside the timeline, the dashes and dots match the years, and the hover text appears. Report any console errors.

## Do not

- Do not change which year a layer draws, apart from snapshot layers before their first year.
- Do not add a year-range filter (parcel, Deferred).
- Do not move any other control between the Landscape panel and the timeline.
- Do not deploy to production.

## Done when

- The button grows the timeline to show the lanes, and the badge counts as above.
- The Years line is gone from the settings card.
- Built, Roads and Energy are drawn in every year, and their lanes show the years carried back.
- The tests pass, and the browser check shows what step 7 lists.
- The user docs describe the lanes and the snapshot years.
- The task is ticked in the parcel and archived on this branch.

## How to work

- Serve the preview on `localhost:5173`. The Mapbox token and the tiles only allow that origin.
