# Task 02 — Map controls

Parcel: [Sooty Earth UI](../../parcels/sooty-earth-ui.md).

Repository: naturewatch-app. Task 01 merged in #581. Its beta redeploy and record are still to come.

## Goal

The map's buttons share one style and keep fixed places. An always-on status strip along the bottom right credits every source on the map and holds the coordinates, the zoom and Info. Measure becomes a ruler button in the right-hand column. The Places and Landscape headings are smaller and clear their corner circles. Nothing touches the Mapbox logo or the strip. Turn all off becomes an icon toggle that can turn the same layers back on. The lanes button loses its misleading badge, and the lanes close on a map click.

## Facts already stored

From the code on 28 December 2026:

- **Buttons.**
  - Info (`InfoButtonComponent.vue`, `.info-trigger`) and Account (`AccountButton.vue`, `.account-trigger`) are 31px squares with an 8px radius.
  - Zoom, compass and locate are Mapbox controls, styled in `App.vue` (`.mapboxgl-ctrl-bottom-right`): 8px-radius groups, a column at `right: 12px; bottom: 56px`, about 140px tall.
  - The shared button is `.map-control.map-icon` in `styles/visual.css`: round, `--map-control-height` (32px, or 28px in the compact tier).
  - Info sits at `right: 12px; bottom: 16px` (`SideButtonsComponent.vue`).
- **Bottom edge.**
  - The Mapbox logo is at the bottom left (6–94px across, 6–29px up). Labels and the basemap button sit 16px up, on top of it.
  - `attributionControl` is off, and the app shows no Mapbox, OpenStreetMap or Google imagery credit anywhere.
- **Cursor strip.**
  - `CursorStrip.vue`, in `.map-status` at `right: 4px; bottom: 0`, shows the place name, the coordinates and the zoom while the pointer is on the map. `useCursor.ts` clears it when the pointer leaves, and it is hidden on touch screens.
  - It touches the open Measure panel and the Info button.
  - The conservation-areas notice (`placesStore.notice`, WDPCA release month and credit) is a separate line beside it.
- **Layer sources.** Each catalog layer has `source.name` and `source.url` (`catalog/layers.json`). Built's name runs to about 90 characters.
- **Timeline and Measure** sit at `bottom: 18px`. The timeline is already centred and kept clear of the Measure panel (task 01).
- **Turn all off** is a text button at the foot of the Landscape list (`DrawerComponent.vue`, `hideAll` → `MapLayerStore.hideAllLayers`).
- **Lanes badge.** `badge` in `TimelineComponent.vue` counts the layers with no data of their own in the selected year (`layersWithoutYear` in `laneText.ts`, used nowhere else). `lanesOpen` is local to the component.
- **Measure** is a 64px circle (`BlobButton` in `MapComponent.vue`, `.blob-measure`) at `right: 96px; bottom: 18px`, opening a panel headed "Measure" (`MeasureComponent.vue`) to the left of the Mapbox column. On a phone it sits above that column.
- **Corner headings.** The Places and Landscape panels open with a 36px circle 20px in from their top right corner. Their headings are `.panel-heading`, from `--panel-heading-size` (25px, or 21px compact), the token the place profile title and Account also use. Task 01 made the Landscape heading as tall as the circle (`DrawerComponent.vue`). The Places heading is not, so the circle overlaps the search box.
- **Map-set chips** (`MapSetChips.vue`) sit under the Landscape circle and move under the open Landscape panel (`setsTop` in `MapComponent.vue`).

## Decided

The user chose on 28 December 2026:

- **An always-on status strip, as in Google Maps.** It sits along the bottom right. The coordinates and zoom stay at the last pointer position, and the sources of what is on the map sit to their left. The map controls and Measure sit just above it.
- **The map-set chips stay at the top centre,** right of the Nature Watch mark.

Added by the user on 28 December 2026, after checking 1090×624:

- **Info moves into the status strip,** as a small icon in its bottom right corner.
- **Measure becomes a ruler icon button** where Info was: the foot of the right-hand column. Hovering it reads "Measure". It opens the Measure panel, which has no heading, only its tools.
- **The Places and Landscape headings are smaller when their panels are open,** and the Places circle no longer covers the search box.

Added by the user on 28 December 2026, while #582 was open:

- **Labels lines up with the basemap switch under it** (both 56px wide).
- **The place name on the profile is smaller:** 22px, or 20px on a phone (was 28px and 24px).
- **Design principle 11, Indispensable items,** added to the [design principles](../../design-principles.md). Applying it now removes the **Countries** button from Places (it listed nothing) and the **Species** tab from the profile (it said there was nothing yet).
- **The credits in the status strip are smaller** (8.5px). The coordinates and zoom keep 10px.
- **"Nature Watch" becomes "Sooty Earth"** wherever the app shows its name: About, the mark's alt text, the style gallery and the page's structured data. About opens with "Sooty Earth maps the remaining old-growth biodiversity areas seen from space, and the places set aside to protect it."
- **About is rebuilt under the principles:** left-aligned in the map-panel style, with a short current intro, the feedback email, and two source lists (published layers with year ranges and linked sources, and the places' sources). The layer descriptions it repeated stay only in Landscape's settings cards, and "coming soon" layers are gone.

## Do this

1. **The status strip** (`CursorStrip.vue`, fed from `MapComponent.vue`). It is one row at the bottom right, `right: 4px; bottom: 0`, 16px tall, reading from left to right:
   - **Sources:**
     - the `source.name` of each visible layer, in Landscape panel order, each linked to its `source.url`;
     - the conservation-areas notice while places are shown;
     - the basemap credit: "© Mapbox © OpenStreetMap", with "Imagery © Google" added on the satellite basemap.
     The sources truncate with an ellipsis, and their full text is in the title.
   - **Place name**, while the pointer rests on a place, as now.
   - **Coordinates and zoom.** These keep the last pointer position when the pointer leaves the map. Before the first move, and on touch screens, they show the map's centre.
   - **Info**, last: the existing Info button as a 16px icon in the strip's corner, still opening the About dialog. `SideButtonsComponent.vue` keeps only Account.

   The strip shows on touch screens too. It never reaches past the Mapbox logo: its max width leaves the logo plus 8px. The separate `.place-notice` line goes.
2. **Everything 8px above the strip and the logo.**
   - Timeline: `bottom: 24px`. The right-hand column starts at `bottom: 24px`.
   - Labels and the basemap start 8px above the logo (`bottom: 37px`).
   - The Landscape panel's cap follows the new column height, in every tier. It uses `--map-control-height`, so the compact tier fits too. On a phone it no longer has a Measure circle to clear.
   - The phone timeline and pill stay at `bottom: 30px`, which already clears the row.
3. **One button style.**
   - Account uses `.map-control.map-icon` and loses its own style.
   - Zoom in, zoom out and compass form one vertical pill. Locate is a round button. Every button is `--map-control-height` square, with the map-control border and background.
   - Zoom, locate and Measure make one right-aligned column with 8px gaps, Measure at the foot.
4. **Measure as a button.**
   - The Measure circle (`BlobButton`, `blob-measure`, `blob-measure.png` if unused elsewhere) goes. A `map-control map-icon` button with the `Ruler` icon takes its place at the foot of the column, `title` and `aria-label` "Measure", `aria-pressed` while open, `is-on` while open.
   - It opens the Measure panel to its left, bottom-aligned with it, in the map-panel style. The panel has no heading, only its tools and notice. It stays open while measuring. The button again, or Escape, closes it. On a phone or a short window it still closes the other panels (`closeOthers`), and they close it.
   - The timeline keeps clear of the panel (task 01's nudge reads its new place).
5. **Corner headings.**
   - One rule in `BlobButton.vue` for panels with a corner circle, in place of the one in `DrawerComponent.vue`: the heading is as tall as the circle, `min-height: calc(56px - var(--map-panel-padding))`, centred, with 40px right padding. The Places search starts below the circle.
   - A new token, `--corner-heading-size`, sets those headings: 20px, or 18px in the compact tier. The place profile title and Account keep `--panel-heading-size`.
6. **Map-set chips at the top centre.** They sit in a row starting 8px right of the mark, at the mark's vertical centre. On a phone they go under the mark. `setsTop`, its observer and the `.map-sets` offsets go.
7. **Turn all off as a toggle.**
   - It is a `map-icon` button in the Landscape heading row, left of the corner circle: `EyeOff` while any layer is on ("Turn all layers off"), `Eye` after that ("Turn the same layers back on").
   - The first press remembers the visible layers and calls `hideAllLayers`. The second press turns that set back on, through a new `MapLayerStore.restoreLayers(titles)`.
   - Turning any layer on by hand forgets the set. The button shows while a layer is on or a set is remembered.
   - Opacity and kinds stay as they are today.
8. **Lanes.**
   - Remove the badge (`badge`, `.lanes-badge`, the count sentence in `lanesLabel`), and `layersWithoutYear` with its test.
   - Move `lanesOpen` into `TimelineStore`, with `setLanesOpen`. The map click handler from task 01 also closes the lanes.
9. **Docs.** `docs/user/using-the-map.md` covers the strip with Info, the control column with Measure, the Measure panel, the headings, the chips, the toggle and the lanes. Remove the sentence on the badge, and Measure from the round buttons.
10. **Check.**
   - The browser check `--sizes set` on `/`, with the panels one at a time and all together, three layers on, the pointer on the map, and conservation areas shown.
   - On top of that: the toggle off and on, a map click with the lanes open, drawing a line with the Measure panel open, and Places open with its circle clear of the search box.
   - Read every screenshot, and fix until nothing touches.
11. **Tests.**
   - Unit tests for `restoreLayers` and for the toggle's forget rule.
   - A test that the strip lists the visible layers' sources in panel order, plus the basemap credit.
   - The lanes close through the store.
   - The catalog suite, `npm run type-check`, `npm run lint`.

## Cost

No cloud work. The beta redeploy waits for the user's go.

## Do not

- Do not move Places, Landscape or Account, or change the tiers from task 01.
- Do not add catalog fields. Short source names, if wanted later, belong in the cookbook recipes in naturewatch-analysis.
- Do not add PostHog events or the feedback control. Those are task 03.

## Done when

- At every size in the set, nothing touches the strip, the Mapbox logo, or another control, with the panels open or closed and the lanes open.
- The toggle turns the same layers off and on. The lanes close on a map click. Measure opens from its button, measures, and closes again. Info opens the About dialog from the strip.
- The after-change checks in the [design principles](../../design-principles.md) are met: panels open and closed, every size in the set, several layers on, controls stay put, keyboard and touch work.
- Tests, type-check and lint pass.

## How to work

Plan from this file. It is the plan once approved. Show the screenshots that changed when reporting. Archive the task on this branch before the pull request merges.
