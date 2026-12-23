# Task 02 — Narrow timeline

Parcel: [Timeline](../../parcels/timeline.md).

Repository: naturewatch-app. Branch `fix/task-02-narrow-timeline` from `develop`, and open one pull request into `develop`. Task 01 merged in #563.

## Goal

- On a narrow screen the timeline spans the map, and every part of it is on screen: the year, Play, the slider, the jump-year button, the lanes button, and the lanes.
- The corner controls sit above it, so nothing overlaps.
- The wide layout stays as it is.

## Facts already stored

From the code and a browser check at 390 × 844, on 23 December 2026:

- **The timeline** is placed by `.timeline` in `src/components/MapComponent.vue`: `bottom: 18px`, centred on the map beside the Places columns, then moved 72px left (`translateX(calc(-50% - 72px))`). It is 480px wide. At 390px it starts 117px off the left edge, and its right end covers the bottom-right controls.
- **Its slider is fixed at 300px.** `SLIDER_WIDTH` and `MARK_INSET` in `src/components/laneText.ts` place the year marks, the lane dots and lines, and the hover line on whole pixels from that width.
- **The bottom-left controls**, Labels and the basemap thumbnail, are `.basemap-button`, 100px up at 720px or less (`margin-bottom`).
- **The bottom-right controls**, zoom, compass and locate, are `.mapboxgl-ctrl-bottom-right` in `src/App.vue`, at `bottom: 56px`. Measure is `.blob-measure`, at `bottom: 192px` at 720px or less. `BlobButton.vue` reads the controls' position to place the Measure panel.
- **The attribution line** is `.map-status` at the bottom right. The Mapbox logo is at the bottom left.
- **With a Places column open**, `measureTimelineRoom()` hides the timeline (`.is-squeezed`) when the map beside the column cannot hold it.
- **The narrow layout** starts at 720px (`@media (max-width: 720px)` in `MapComponent.vue`).

## Decided

The user chose these on 23 December 2026:

- **Full width, corners above.** At 720px or less, the timeline spans the map 8px in from each side, and the corner controls sit just above it. This applies whether or not the lanes are open.
- **Every control stays visible.** Nothing is hidden or moved into a menu.

## Do this

1. **The bar.** At 720px or less, `.timeline` sits 8px in from the map's left and right edges, beside an open Places column, with no 72px shift. It sits high enough that the Mapbox logo and the attribution line stay visible below it. The slider takes the width left over from the other parts, so it grows and shrinks with the screen. The wide layout keeps its 300px slider and its place.
2. **The lanes follow the slider.** The year marks, the lane dots and lines, the hover line, and the year under the pointer are worked out from the slider's measured width, not from `SLIDER_WIDTH`. They stay on whole pixels. Measure it when the timeline mounts and whenever it resizes.
3. **Corners above the bar.** `MapComponent.vue` already observes `.timeline`. From its height, set a CSS variable on the map frame for the space the timeline takes at the bottom, or 0 while it is hidden. At 720px or less, the Labels and basemap buttons, the zoom, compass and locate controls, and Measure sit at least that far up. With the lanes open, they move up with them. Check that the Measure panel still opens beside its button.
4. **Beside an open Places column.** The timeline fills the map strip beside the column. It is hidden, as today, when that strip leaves the slider less than 180px.
5. **Tests.**
   - Vitest for `laneText.ts`: the year offsets and the nearest year for a narrower slider.
   - Vitest for the timeline: the dots and the hover line placed from a slider narrower than 300px.
   - The catalog suite, `npm run type-check` and `npm run lint`.
6. **Docs.** In `docs/user/using-the-map.md`, a sentence on the timeline on a narrow screen: it spans the map, and the corner controls sit above it.
7. **Browser check** on `localhost:5173` at 390 × 844, 600 × 900, 720 × 900 and 1440 × 900, with Crops, Built and Treeloss on, lanes closed and open:
   - Every part of the timeline is on screen, and nothing overlaps the corner controls, Measure, the Mapbox logo or the attribution line.
   - The dots and the hover line sit on the year marks.
   - At 1440 the timeline looks as it does on `develop`.
   - At 390 with the Places list open, the timeline is hidden, and it shows again when the list closes.
   - Report any console errors.

## Do not

- Do not hide or remove any timeline control on a narrow screen.
- Do not change the wide layout.
- Do not deploy to production.

## Done when

- At 390, 600 and 720px every part of the timeline is on screen, and the corner controls sit above it with or without the lanes open.
- The lanes and the hover line line up with a slider of any width.
- The tests pass, and the browser check shows what step 7 lists.
- The user docs describe the narrow timeline.
- The task is ticked in the parcel and archived on this branch.

## How to work

- Serve the preview on `localhost:5173`. The Mapbox token and the tiles only allow that origin.
