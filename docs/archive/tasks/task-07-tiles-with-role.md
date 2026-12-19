# Task 07 — Tiles with the role

Parcel: [Management Units](../parcels/management-units.md).

Repositories: naturewatch-analysis builds the tiles, and naturewatch-app reads them. In naturewatch-analysis, branch `data/task-07-tiles-with-role` from `main` and open one pull request into `main`. Here, branch `feat/task-07-tiles-with-role` from `develop` and open one pull request into `develop`. Each pull request links the other. Task 06 merged in #542.

## Goal

- Every feature in the protected-area archive carries `area_role`.
- The archive is rebuilt once, on hosted, after the user approves the cost.
- The map hides additional designations by the tile role, not by a list of ids. A selected, hovered or Related area still draws.

## Facts already stored

From the code, the bucket and the hosted database, on 19 December 2026:

- **Hosted roles.** 39,450 published conservation areas: 37,320 management units and 2,130 additional designations. `places.area_role` is `text`.
- **The archive.** `gs://nature-watch-tiles/places/protected-areas/v1/places.pmtiles` holds 491,711,008 bytes and 39,457 places. It was built on 12 November 2026, so it predates tasks 01–06. The Selous redraw from task 05, and any boundary approved since, are not drawn yet.
- **The rollback copy.** `v1/places.previous.pmtiles` is the 31 October build, 677,532,109 bytes. `submit --replace` stops while it exists. It has to be deleted first, and deleting it needs approval.
- **The build** (`places/protected_areas.py` in naturewatch-analysis):
  - The recipe `cookbook/recipes/places-protected-areas.yaml` lists the properties `id`, `area_km2` and `cropland_percent`.
  - `OPTIONAL_PROPERTIES` allows `cropland_percent` and `place_type_id`, with their types in `PROPERTY_TYPES`.
  - `PLACES_SQL` reads `places.place_type_id` but not `area_role`.
  - The proof checks every copied field at every zoom.
- **Expected cost**, from the run of 12 November 2026: about 26 minutes of spot `e2-standard-8` in `europe-west1`, roughly $0.04. The job reads about 3 GB from the database. The archive and its rollback copy cost about $0.02 a month. The image of 31 October is reused, so no image is built.
- **The map today** (`src/places/usePlaceBoundaries.ts`). `listedAreasFilter()` leaves out `placesStore.designationIds`, which `additional_designation_ids()` fills once per page load and again after a role changes. The places list uses the same ids in two places:
  - an area made additional leaves the list at once;
  - a card is tagged "Additional designation".
- **Withdrawn places** are left out by their own id list (`withdrawn_place_ids()`). This task does not change that.

## Decided

- **Role changes reach the map at the next rebuild.** The map filters only on the tile role. The list, a card's tag and the profile still read the database, so they change at once. A selected, hovered or Related area draws whatever its tile role.
- **The map keeps a feature unless its role is `additional_designation`.** A feature without the property still draws.
- **The archive is replaced in place,** with `submit --replace`, as on 12 November. An app that does not read the role ignores the property.
- **The tiles are rebuilt before the app change merges.** If the app change merged first, the additional designations would draw on the map until the rebuild.

## Do this

### naturewatch-analysis

1. **The property.**
   - Allow `area_role` as an optional string property.
   - `PLACES_SQL` reads `places.area_role`.
   - A place without a role stops the build, as a missing `place_type_id` does.
   - Add `area_role` to the protected-area recipe, after `cropland_percent`.
   - The proof checks the role at every zoom, as it checks the other fields.
2. **Tests.**
   - A recipe with `area_role` is valid. A feature carries its role.
   - A place with no role stops the build.
   - `python -m pytest places cookbook`.
3. **Laptop proof.**
   - Run `prove --bbox=29.5,-20.5,31.5,-19.5` against the local Supabase stack loaded with the app's `records_fixture.sql`.
   - Record the result in `places/README.md`.
4. **Estimate and stop.**
   - Write the expected cost in `places/README.md`.
   - Stop until the user approves two steps: deleting the 31 October rollback copy, and the Batch job.
5. **Hosted run, after approval.**
   - Delete `v1/places.previous.pmtiles`.
   - Run `submit --replace`. The 12 November build becomes the rollback copy.
   - Record the job id, status and cancel commands, then return without waiting.
   - When it ends, record the result in `places/README.md` as the earlier runs are: places, roles, bytes, times, largest tile per zoom, and cost.
6. **Docs.** In `places/README.md`, add `area_role` to "What a feature contains" and to the flags.

### naturewatch-app

7. **Map.**
   - `listedAreasFilter()` leaves out features whose `area_role` is `additional_designation`, instead of the ids.
   - `designationIds` leaves the map's filter and its watch. The list still uses it.
   - Update the `api.ts`, store and filter comments that say "until the tiles carry the role".
8. **Tests.**
   - The vitest for the map filter: the role leaves an area out, and a Related set, a hover and a selection still draw it.
   - The catalog suite, `npm run type-check` and `npm run lint`.
9. **Docs.**
   - `docs/blueprint.md`:
     - the tile properties include `area_role`;
     - the map hides additional designations by that property;
     - a role change shows on the map at the next rebuild.
   - `docs/user/`: only if a sentence there now says something wrong.
10. **Browser check** on `localhost:5173` against the rebuilt hosted tiles, wide and narrow:
    - Dartmoor draws. North Dartmoor does not draw on the map, but draws in Dartmoor's Related set.
    - Selous draws its redrawn shape beside Nyerere.
    - A standalone SSSI draws.
    - Report any console errors.

## Do not

- Do not add a migration, and do not remove `additional_designation_ids()`. The list still uses it.
- Do not rebuild the recognition or ecoregion archives.
- Do not change how withdrawn places are left out.
- Do not delete the new rollback copy.
- Do not submit the Batch job or delete anything in the bucket before the user approves.
- Do not deploy to production.

## Done when

- The protected-area archive on hosted carries `area_role` on every feature. The proof passed, and the run is recorded with its cost.
- The map leaves out additional designations by role, and no longer reads the id list for its filter.
- The tests pass, and the browser check shows what step 10 lists.
- The two pull requests link each other. The analysis one merged first.
- The task is archived on this branch.

## How to work

- Roll back the tiles with the `gcloud storage cp` command in `places/README.md`, which copies `v1/places.previous.pmtiles` over `v1/places.pmtiles`.
- If the proof fails, or a tile grows past 500 KB where it was under before, stop and report before submitting again.
