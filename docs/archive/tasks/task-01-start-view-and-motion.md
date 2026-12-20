# Task 01 — Start view and motion

Parcel: [Backlog Bits](../../parcels/backlog-bits.md).

Repository: naturewatch-app. Branch `feat/task-01-start-view-and-motion` from `develop`, and open one pull request into `develop`. The parcel merged in #547.

## Goal

- The map opens on the visitor's last view. A first visit opens zoomed out over Africa.
- Opening or closing a panel never moves the map. Panels lie over the globe, as in Google Maps.
- A move the app makes, to a place or to a filter's places, is one slow, eased glide that leaves room for the open panels.

## Facts already stored

From the code, on 20 December 2026:

- **The start view** is fixed in `mapOptions` in `src/components/MapComponent.vue`: centre `[20.23928, 7.35074]`, zoom 5. The app keeps nothing in `localStorage` yet.
- **A link to a place** frames that place once the map loads (`framedOnLoad` and `frameSelectedPlace` in `src/places/usePlaceBoundaries.ts`).
- **The map follows the panels.** `panelsPadding()` sets the map's own left padding to the width the Places columns cover. On a narrow screen (`max-width: 720px`) it is none.
  - `followPanels()` eases to the new padding over 900 ms (`PADDING_EASE_MS`), so the globe slides to centre in the free space.
  - `MapComponent.vue` calls it from a `ResizeObserver` on the panels and a watch on the selected place and Places being open.
  - Every `moveend` also calls `applyPanelsPadding(…, false)`, which jumps the centre to keep the view in place.
- **Moves to a place or a filter** go through `flyToBounds()`, a `flyTo` with `FLIGHT = { speed: 0.35, curve: 1.42 }`, so even a short move rises and dives. `withFlight()` waits for the panels to settle before it starts, and eases the padding if it does not fly. Without `essential`, a reduced-motion setting skips the flight.
- **Callers.** `frameSelectedPlace()` (a place outside the view, or Zoom to place), `fitKeptPlaces()` (Filter's apply), and `flyToBox()` (boundary preview and edit).
- **The user docs** describe the sliding map and the flights in `docs/user/using-the-map.md`, in the Places paragraph that starts "Opening Places shrinks that circle".

## Decided

The user chose these on 20 December 2026:

- **The last view** is the centre, zoom, bearing and pitch, kept in `localStorage` after each move ends. A missing or unreadable value gives the Africa view. The app does not ask for the visitor's location.
- **The Africa view** shows the whole continent on a wide screen, about centre `[20, 2]` and zoom 2.5. The browser check settles the numbers.
- **A place opened before the boundaries first draw** is still framed, over the saved view. The map has no place link: `/places/:id` is a page without the map (found while working, 20 December 2026).
- **Panels overlay the map.** The map's own padding stays zero. Nothing moves the map when a panel opens, closes or changes width.
- **A move leaves room for the panels.** It computes its camera with the open panels and a margin as padding, so the place lands in the free space, and the padding does not stay on the map after it.
- **A short move glides.** If the target is near the current view, the move is an `easeTo` with ease-in-out, about 1.5–2.5 s by distance. A long move, for example to another continent, stays a `flyTo`, slower and with a lower arc than today. The browser check settles the threshold and the timings.

## Do this

1. **Start view.**
   - Add a small module beside `MapComponent.vue`, for example `startView.ts`. It reads and writes the saved view, checks each value, and returns the Africa view when it cannot.
   - `mapOptions` takes its centre, zoom, bearing and pitch from it.
   - Save the view on `moveend`.
2. **Panels overlay.**
   - Remove `followPanels()`, `applyPanelsPadding()` and the `moveend` jump, and their calls in `MapComponent.vue`. Keep the `ResizeObserver` for what else it measures, the profile and the timeline room.
   - `withFlight()` no longer eases the padding when it does not fly.
3. **Moves.**
   - `flyToBounds()` and the place flight compute the camera with `panelPadding()`. They place the target in the free space without leaving padding on the map.
   - Choose `easeTo` or `flyTo` by distance, as decided. Keep reduced-motion behaviour.
4. **Tests.**
   - Vitest for the start view: a good saved view, a missing one, bad values, and blocked storage.
   - Vitest for the choice between a glide and a flight, if it is a pure function.
   - Update the specs that expect the padding to follow the panels.
   - The catalog suite, `npm run type-check` and `npm run lint`.
5. **Docs.** In `docs/user/using-the-map.md`, say where the map opens, and replace the sentences on the sliding map and the rise-and-dive flights. Change `docs/blueprint.md` only if a sentence there is now wrong.
6. **Browser check** on `localhost:5173`, wide and narrow:
   - A first visit shows the whole of Africa. After a pan and a reload, the map opens where it was left.
   - A place opened from search, before the boundaries first draw, is framed.
   - Opening and closing Places and a profile does not move the map.
   - Filter by a country: the map glides to it, and its places sit right of the open panels.
   - A place on another continent still flies there.
   - Report any console errors.

## Do not

- Do not ask for the visitor's location.
- Do not change how the map moves under a drag, a scroll or the zoom buttons.
- Do not change what In view or the list counts as the view.
- Do not change the Landscape panel, which already adds no padding.
- Do not deploy to production.

## Done when

- The map opens on the last view, or on Africa the first time, and a place opened before the first draw is still framed.
- Panels never move the map, and moves to a place or a filter glide into the free space.
- The tests pass, and the browser check shows what step 6 lists.
- The user docs say what the map now does.
- The task is archived on this branch.

## How to work

- Serve the preview on `localhost:5173`. The Mapbox token and the tiles only allow that origin.
- If the overlay makes a common move land behind a panel, stop and report it before working around it.
