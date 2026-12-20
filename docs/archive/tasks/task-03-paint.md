# Task 03 — Paint

Parcel: [Backlog Bits](../../parcels/backlog-bits.md).

Repository: naturewatch-app. Branch `feat/task-03-paint` from `develop`, and open one pull request into `develop`. Task 02 merged in #549.

## Goal

- Mines are earth red on both basemaps.
- The ecoregion fill fades as the map zooms in.

## Facts already stored

From the code, on 20 December 2026:

- **Mines** are one ochre in `src/catalog/layers.json`: the layer's `display.color` and every kind under `tiles.features` are `#b07a12`, with `colorSatellite` `#f2c14e`. `src/catalog/__tests__/catalog.spec.ts` checks both values for every kind. The naturewatch-analysis recipes do not carry the colour.
- **Colours in use nearby.** Fire red-orange `#f8674a`, Energy brown `#7a4a1e`, Crops orange `#e59139`. The World Heritage outline on satellite is also `#f2c14e`, in `src/places/display.ts`. It stays.
- **Ecoregions** fill at a flat `ECOREGION_FILL_OPACITY = 0.35` in `src/places/usePlaceBoundaries.ts`, with no outline. `src/places/__tests__/usePlaceBoundaries.spec.ts` expects 0.35.
- **Conservation areas** already fade, with `PLACE_FILL_OPACITY`: 0.6 at zoom 4, 0.2 at 7, 0.06 at 9.
- **Recognitions** are outlines only. Their fill is transparent and only catches clicks.
- **The user docs.** `docs/user/data.md` gives the mine ochre under Mines, "Colour.". `docs/user/using-the-map.md` says ecoregions "are drawn at 35% opacity".

## Decided

The user chose these on 20 December 2026:

- **The mine red** is rust: `#9c3d26` on the monochrome basemap and `#e8866a` on satellite, for every kind.
- **The ecoregion fill** stays 0.35 to zoom 4, then fades to about 0.06 by zoom 9. The browser check settles the numbers.
- **Recognitions stay as they are**: outlines only, with no fill. The parcel's goal line for this task changes to match.

## Do this

1. **Mines.** In `layers.json`, set `display.color` and each kind's `color` to `#9c3d26` and `colorSatellite` to `#e8866a`. Update the catalog spec.
2. **Ecoregions.** Make the ecoregion fill opacity an `interpolate` on zoom, as `PLACE_FILL_OPACITY` is. Update the spec.
3. **Tests.** The catalog suite, the places specs, `npm run type-check` and `npm run lint`.
4. **Docs.**
   - In `docs/user/data.md`, give the new mine colour.
   - In `docs/user/using-the-map.md`, say how the ecoregion fill fades.
   - In the parcel, change task 03's goal line and the Design section so recognitions are not faded.
5. **Browser check** on `localhost:5173`, wide and narrow:
   - Mines on, over a mining region such as the Zambian Copperbelt, at about zoom 6 and zoom 11, on both basemaps. The red reads as earth, apart from Fire and Energy.
   - Ecoregions on at about zoom 3, 6 and 9. The fill is as strong as today when zoomed out and faint closer in.
   - Report any console errors.

## Do not

- Do not give recognitions a fill or change their outlines.
- Do not change the conservation-area paint.
- Do not change the mine tiles, kinds or toggles.
- Do not deploy to production.

## Done when

- Mines are rust red on both basemaps, and the ecoregion fill fades with zoom.
- The tests pass, and the browser check shows what step 5 lists.
- The user docs and the parcel say what the map now does.
- The task is archived on this branch.

## How to work

- Serve the preview on `localhost:5173`. The Mapbox token and the tiles only allow that origin.
