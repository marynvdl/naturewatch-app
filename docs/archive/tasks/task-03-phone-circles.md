# Task 03 — Phone circles

Parcel: [Timeline](../parcels/timeline.md).

Repository: naturewatch-app. Branch `fix/task-03-phone-circles` from `develop`, and open one pull request into `develop`. Task 02 merged in #564.

## Goal

- On a phone the Places, Landscape and Measure circles take less of the screen.
- Measure no longer overlaps the zoom, compass and locate controls.
- The wide layout stays as it is.

## Facts already stored

From the code and a browser check at 390 × 844, on 23 December 2026:

- **The circles** are `BlobButton.vue`, sized by `--blob-size` and labelled at `--blob-label`. It reads both when it mounts and each time it opens or closes. In `MapComponent.vue`:
  - `.blob-places` is at the top left, 112px.
  - `.blob-layers` (Landscape) is 12px from the right at `top: 132px`, 112px.
  - `.blob-measure` is 2/3 of that, 74.667px with a 13.333px label.
- **Beside an open Places column** on a phone, Landscape and Measure are already 64px with an 11px label (`.has-list .blob-layers` and the rules after it).
- **The map set chips** (`.map-sets`) sit under the Landscape circle at `top: 256px`, or at `top: 204px` beside an open column on a phone.
- **Measure overlaps the zoom column by 4px.** On a phone Measure sits 136px above the foot of the zoom, compass and locate column (`.blob-measure`, `bottom: calc(max(56px, calc(var(--timeline-clearance) + 40px)) + 136px)`), and that column is 140px tall. At 390px Measure ends at y 652 and the column starts at y 648.
- **The phone layout** starts at 720px (`@media (max-width: 720px)`).

## Decided

The user chose these on 23 December 2026:

- **64px circles on a phone.** At 720px or less, Places, Landscape and Measure are all 64px with an 11px label, the size already used beside an open column.
- **This task joins the Timeline parcel** as task 03.

## Do this

1. **Circle size.** In the 720px block of `MapComponent.vue`, set `--blob-size: 64px` and `--blob-label: 11px` on `.blob-places`, `.blob-layers` and `.blob-measure`. Remove the column-only size rules that this makes the same.
2. **Chips under Landscape.** On a phone the map set chips sit at `top: 204px` under the smaller Landscape circle, whether or not a column is open.
3. **Measure above the controls.** On a phone Measure's foot sits 8px above the top of the zoom column: the column's foot plus its 140px height plus 8px. Check that the Measure panel still opens beside its circle.
4. **Places open and closed.** Check that the Places circle still shrinks onto the list when it opens, and the Landscape panel still opens from its circle.
5. **Tests.** The catalog suite, the full Vitest run, `npm run type-check` and `npm run lint`. No new tests are needed for CSS alone.
6. **Docs.** If `docs/user/using-the-map.md` gives a circle's size on a phone, update it.
7. **Browser check** on `localhost:5173` at 390 × 844, 720 × 900 and 1440 × 900, with Crops on and the lanes closed and open:
   - The three circles are 64px on a phone and unchanged at 1440.
   - Measure, the zoom column, the info button, the basemap buttons and the timeline do not overlap.
   - The Landscape panel and the Measure panel open from their circles, and Places opens and closes.
   - Report any console errors.

## Do not

- Do not move a circle to another corner, or hide one.
- Do not change the wide layout.
- Do not deploy to production.

## Done when

- At 390 and 720px the three circles are 64px, and Measure sits clear above the zoom column with or without the timeline lanes open.
- The panels still open from their circles.
- The tests pass, and the browser check shows what step 7 lists.
- The task is ticked in the parcel and archived on this branch.

## How to work

- Serve the preview on `localhost:5173`. The Mapbox token and the tiles only allow that origin.
