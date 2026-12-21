# Task 05 — Layer controls

Parcel: [Backlog Bits](../../parcels/backlog-bits.md).

Repository: naturewatch-app. Branch `feat/task-05-layer-controls` from `develop`, and open one pull request into `develop`. Task 04 merged in #551.

## Goal

- The Landscape panel can turn every layer off in one click.
- The Energy settings card can turn the power lines off, beside the kinds of site.

## Facts already stored

From the code, on 21 December 2026:

- **The Landscape panel** is `src/components/DrawerComponent.vue`. Each layer button calls `handleButtonClick(title)`. That toggles the layer in `useMapLayerStore` (`src/store/MapLayerStore.ts`), then shows the timeline only while a layer is on (`timelineStore.toggleTimelineVisibility`). `MapComponent.vue` watches `visible` and adds or removes the layer's map layers.
- **A layer's settings** are `opacity` and `feature_groups_off` on its `MapLayer`, kept for the session. Turning a layer off does not clear them.
- **Kinds** in the settings card lists `featureFilterOptions(layer.tiles.features)` from `src/catalog/featureLayers.ts`, one toggle per colour, with a coloured dot. A toggle calls `mapLayerStore.setFeatureGroups()`, and `MapComponent.vue` applies the filter to the feature layers.
- **Energy** is the only layer with both a raster and features. The raster is the power lines (`tiles.url`, painted by `tiles.sharePaint`, brown `#7a4a1e`). The features are the power sites, in ten groups shown as eight toggles. Every other layer with features is vector only.
- **The user docs** describe the settings card in `docs/user/using-the-map.md` and Energy's Kinds in `docs/user/data.md`.

## Decided

The user chose these on 21 December 2026:

- **Turn all off** is a small text button at the foot of the layer list. It shows only while at least one layer is on.
- It turns the layers off and nothing else. Each layer keeps its opacity and Kinds for the session, as it does when turned off by its own button.

## Do this

1. **Turn all off.**
   - Add `hideAllLayers()` to `MapLayerStore.ts`. It sets `visible` false on every layer.
   - In `DrawerComponent.vue`, add the button after the last group, in the panel's existing control style. Show it while `getVisibleLayers()` is not empty. A click hides all the layers and hides the timeline, as the last layer's own button would.
2. **Power lines toggle.**
   - In the catalog, give a layer with a raster and features an optional label for its raster toggle, `tiles.rasterToggle: "Power lines"`, typed in `src/catalog/types.ts` and carried onto `MapLayer` by `buildMapLayers`.
   - Store `raster_off` on the `MapLayer`, set by a new `setRasterShown(title, on)` in the store, kept for the session like `feature_groups_off`.
   - In the settings card, the Kinds row starts with a Power lines toggle, its dot in the raster colour, before the site toggles. It uses the same button as the site toggles.
   - `MapComponent.vue` sets the raster map layer's visibility from `raster_off`: when it changes, and whenever the layer is added again, after a year or basemap change. The sites stay as they are.
3. **Tests.**
   - Vitest for the store: `hideAllLayers()` keeps opacity and `feature_groups_off`; `setRasterShown()`.
   - Vitest for the panel: the button shows only while a layer is on, and a click turns every layer off. The Power lines toggle shows for Energy only.
   - The catalog suite, with a check that `rasterToggle` is only set on a layer with both a raster and features.
   - `npm run type-check` and `npm run lint`.
4. **Docs.**
   - `docs/user/using-the-map.md`: the Turn all off button, after the paragraph on the layer buttons.
   - `docs/user/data.md`: the Energy row says Kinds turns the power lines and each kind of site on or off.
5. **Browser check** on `localhost:5173`, wide and narrow:
   - Turn on Energy and Mines. Turn all off shows. A click turns both off and hides the timeline, and the button goes.
   - Turn Energy on again. In its settings card, Power lines off hides the brown shade and keeps the sites. On again brings it back. It stays off after a basemap switch.
   - Report any console errors.

## Do not

- Do not reset opacity or Kinds when turning all off.
- Do not add a raster toggle to any other layer.
- Do not change the places drawn on the map; Turn all off is for the Landscape layers only.
- Do not deploy to production.

## Done when

- One click turns every Landscape layer off, and the Energy settings card turns the power lines off and on.
- The tests pass, and the browser check shows what step 5 lists.
- The user docs describe both controls.
- The task is archived on this branch.

## How to work

- Serve the preview on `localhost:5173`. The Mapbox token and the tiles only allow that origin.
