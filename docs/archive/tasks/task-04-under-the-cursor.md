# Task 04 — Under the cursor

Parcel: [Backlog Bits](../../parcels/backlog-bits.md).

Repository: naturewatch-app. Branch `feat/task-04-under-the-cursor` from `develop`, and open one pull request into `develop`. Task 03 merged in #550.

## Goal

- With a mouse, a small pill at the bottom right names the top place under the cursor, with its latitude, longitude and the zoom. It replaces the hover tooltip.
- A right-click, or a long press on a touch screen, opens a list beside the cursor: Copy coordinates, then the places and the map features under the cursor. Hovering an item outlines it on the map, and a click opens it.
- Both come from one lookup of what is under a point.

## Facts already stored

From the code, on 20 December 2026:

- **The hover tooltip.** `onMapMouseMove()` in `src/places/usePlaceBoundaries.ts` waits until the pointer rests (`TIP_DELAY` 600 ms, `TIP_SLOP` 4 px). Then `placeAt()` picks the top drawn place, a conservation area or recognition before the ecoregion under it. `loadPlaceName()` in `src/places/api.ts` reads its name from `place_summaries`, and caches it. The name goes in `placesStore.mapTip`, which `MapComponent.vue` draws as `.map-place-tip`. `hideTip()` runs on `mouseout`, `movestart` and `mousedown`.
- **Right-click** calls `displayCoordinates()` in `MapComponent.vue`. That opens `src/components/CoordinatesComponent.vue` at the pointer: the coordinates to 5 decimals with N/S and E/W, and a copy button. It closes on a press outside, Escape, or `movestart`. Dragging with the right mouse button rotates the map.
- **Places under a point** are found with `queryRenderedFeatures` on `places-fill`, `recognitions-fill` and `ecoregions-fill`. A click calls `placesStore.selectPlace(id, 'map')`. A place has a hover outline already: `placesStore.hoverPlace(id, on)` sets `hoveredId`, and the `*-hover-line` layers filter on it.
- **Map features** are found with `featureAt()` in `src/catalog/featureLayers.ts`. It returns one hit, the top clickable feature, from the `-features-` layers whose part is `fill`, `line` or `points`, or zoomed-out dots. `useFeatureCard().choose(point)` opens its card when the zoom is at least `cardMinZoom(part)`. `featureCard(part, properties).title` is the card's title. Catalog features have no hover outline. The tiles have no common id property. Dams carry `dam_id`, and some layers carry `osm_id`.
- **The user docs** describe the tooltip in `docs/user/using-the-map.md`: "Resting the pointer on a drawn place on the map for a moment shows its name in a small box above the pointer." They do not describe the right-click.

## Decided

The user chose these on 20 December 2026:

- **The strip** is a small pill at the bottom right, beside the attribution. It names only the top place under the cursor, as the tooltip does now, and the cursor's latitude, longitude and the zoom. Without a place it shows the coordinates and the zoom. The controls do not move.
- **The right-click list** lies beside the cursor. Copy coordinates comes first. Then it lists every drawn place under the cursor, top first, and every catalog feature that opens a card at the current zoom. It does not list stored places that are not drawn. Corrections wait for task 06.
- **Hovering an item** outlines it. Places use their existing hover outline. Catalog features get new highlight layers, one line layer per drawn feature layer, filtered to the hovered feature.
- **Touch screens** show no strip. A long press opens the same list.

## Do this

1. **One lookup.** Add `src/components/underCursor.ts` with a function that takes the map and a point. It returns the items under that point in drawing order, top first:
   - Places, with their id and type, as `placeAt()` orders them.
   - Map features, with the layer, part and properties, from `featureAt()`'s layers, for each feature that opens a card at the current zoom.
   - The strip uses the first place. The list uses them all. Names come from `loadPlaceName()` for places, and from the card title for features.
2. **The strip.**
   - A new component, `src/components/CursorStrip.vue`. It shows the coordinates as Copy coordinates writes them, then the zoom.
   - The coordinates follow the pointer. The place name waits until the pointer rests, as the tooltip did.
   - It hides on `mouseout`, and when the device has no hover (`(hover: none)`).
   - Remove `mapTip`, `.map-place-tip` and the tooltip code in `usePlaceBoundaries.ts`. Move `placeAt()` into the lookup.
3. **The right-click list.**
   - Grow `CoordinatesComponent.vue` into the list, with Copy coordinates first. Keep its closing rules.
   - Each row names the item and its type, for example "Kafue National Park · Conservation area" or "Konkola · Mine".
   - Hovering a row outlines it. A click on a place selects it. A click on a feature opens its card at the right-clicked point. Either closes the list.
   - A long press (about 500 ms with less than 10 px of movement) opens it on a touch screen.
4. **Feature outlines.**
   - For each drawn clickable feature layer, add one thin highlight layer with an empty filter. A line or ring for points, in the basemap's mark colour.
   - Hovering a row sets the filter to that feature. Use its Mapbox feature `id` when the tiles carry one, otherwise `dam_id` or `osm_id`. If a layer has none of these, note it in the pull request and outline nothing for it.
   - The highlight layers go when their layer is removed.
5. **Tests.**
   - Vitest for the lookup: the place order, a feature below its card zoom left out, and an empty point.
   - Vitest for the list: the rows, hover, click, and Copy coordinates.
   - Update the specs that expect `mapTip`.
   - The catalog suite, `npm run type-check` and `npm run lint`.
6. **Docs.** In `docs/user/using-the-map.md`, replace the tooltip sentence with the strip, and describe the right-click list and the long press.
7. **Browser check** on `localhost:5173`, wide and narrow:
   - Wide: rest the pointer over a conservation area. The strip names it, with coordinates and zoom. Over open ground it shows only the coordinates and zoom.
   - Wide: right-click over a park with a mine or dam inside it, with that layer on. The list shows Copy coordinates, the places and the feature. Hovering each row outlines it, and a click opens it.
   - Narrow: no strip. The list opens with a long press.
   - Report any console errors.

## Do not

- Do not list stored places that are not drawn, or corrections.
- Do not change what a plain left-click opens.
- Do not change right-drag rotation.
- Do not move the other map controls.
- Do not deploy to production.

## Done when

- The strip and the right-click list come from one lookup, and the hover tooltip is gone.
- Hovering a list row outlines its place or feature, and a click opens it.
- The tests pass, and the browser check shows what step 7 lists.
- The user docs describe the strip and the list.
- The task is archived on this branch.

## How to work

- Serve the preview on `localhost:5173`. The Mapbox token and the tiles only allow that origin.
- Check which feature layers carry an id before writing the outline filters.
