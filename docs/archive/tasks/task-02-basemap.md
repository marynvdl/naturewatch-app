# Task 02 — Basemap

Parcel: [Backlog Bits](../../parcels/backlog-bits.md).

Repository: naturewatch-app. Branch `feat/task-02-basemap` from `develop`, and open one pull request into `develop`. Task 01 merged in #548.

## Goal

- Labels shows and hides country borders on both basemaps.
- Satellite shows Google imagery only. Mapbox's own satellite image is gone. Its road lines, borders and labels stay on top, under Labels.

## Facts already stored

From the code and the Mapbox styles, on 20 December 2026:

- **The basemaps** are set in `src/store/BasemapStore.ts`.
  - Monochrome is `mapbox://styles/mapbox/standard`, imported as `basemap`, with the monochrome theme.
  - Satellite is the Studio style `mapbox://styles/nature-watch/clhasd44b012301pg7dilg74p`, "Satellite Streets". It also carries `SatelliteLayer`, the Google raster `mt.google.com/vt/lyrs=s`.
- **The Satellite Streets style** has a `background` layer (`hsl(222, 56%, 4%)`, opacity 0.9) and then a `satellite` raster layer from `mapbox://mapbox.satellite`. Above those come the `composite` (streets v8) road lines, `admin-0`/`admin-1` boundary lines, and the labels.
- **The Google raster** is added on `style.load` by `addSourceAndLayer()`. `addLayerToMap()` puts it before the first line layer, so it sits above the `satellite` raster and below the roads, borders and labels. Mapbox imagery shows only where Google tiles are missing or still loading.
- **Labels** is `setLabels()` in `src/components/MapComponent.vue`.
  - On Standard it sets `showPlaceLabels`, `showPointOfInterestLabels`, `showRoadLabels` and `showTransitLabels`. It does not set `showAdminBoundaries`, so the borders always show on Monochrome. Standard offers `showAdminBoundaries` in its config schema.
  - On Satellite it hides every `line` and `symbol` layer that reads a `mapbox://` source (`togglesWithLabels()` in `src/components/mapLabels.ts`). That already includes the `admin-*` borders and the road lines.
- **The user docs** describe Labels in `docs/user/using-the-map.md`: "It hides the basemap's labels and lines only, …".

## Decided

The user chose these on 20 December 2026:

- **The Mapbox satellite image is removed in the app code**, not in Mapbox Studio.
- **Road lines stay on satellite.** Only the `satellite` raster goes. Roads, borders and labels still show and hide with Labels.

## Do this

1. **Borders on Monochrome.** `setLabels()` also sets `showAdminBoundaries` to the Labels state.
2. **Google only on Satellite.**
   - On `style.load`, remove the style's raster layers that read a `mapbox://` source, so the `satellite` layer goes. Put the test of which layers go in `mapLabels.ts` beside `togglesWithLabels()`, as a pure function.
   - Leave the `background` layer. The browser check shows whether the dark background while Google tiles load looks right. If it does not, report it rather than restyling it.
3. **Tests.**
   - Vitest for the new function: the `mapbox.satellite` raster goes. The Google raster, catalog rasters and the background stay.
   - The catalog suite, `npm run type-check` and `npm run lint`.
4. **Docs.** In `docs/user/using-the-map.md`, say that Labels also shows and hides country borders, and that satellite is Google imagery. Change `docs/blueprint.md` only if a sentence there is now wrong.
5. **Browser check** on `localhost:5173`, wide and narrow:
   - Monochrome with Labels on shows borders. With Labels off, no borders and no labels.
   - Satellite shows Google imagery, with borders, roads and labels while Labels is on, and none of them while it is off.
   - Switch the basemap both ways with Labels off. It stays off on the new basemap.
   - Report any console errors.

## Do not

- Do not edit the Studio style.
- Do not change the outlines the app draws: places, corrections, measurements, catalog layers.
- Do not change the basemap switch or the Labels button.
- Do not deploy to production.

## Done when

- Labels shows and hides country borders on both basemaps.
- Satellite shows no Mapbox imagery, and keeps its roads, borders and labels under Labels.
- The tests pass, and the browser check shows what step 5 lists.
- The user docs say what Labels and the satellite basemap now do.
- The task is archived on this branch.

## How to work

- Serve the preview on `localhost:5173`. The Mapbox token and the tiles only allow that origin.
