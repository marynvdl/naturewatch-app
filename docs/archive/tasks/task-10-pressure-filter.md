# Task 10 — Filter places by pressure

Parcel: [Stats Ledger](../../parcels/stats-ledger.md).

Repository: both. naturewatch-app holds the migration, the list reads, the frontend, this file, the parcel and the docs. naturewatch-analysis holds the one change to the load. Task 09 merged in #571.

## Goal

The places list can be filtered and sorted by how much of a place is Intact in the latest year of the dominant pressure, such as Intact at least 80%, for every place type. Each card on the list shows the place's Intact ring, as the profile does. The list reads one materialized row a place, which the dominant-pressure load refreshes.

## Facts already stored

From the code and the hosted database, on 24 December 2026:

- **The rows.** `place_stats_preferred` holds `dominant_<class>_area` in km² for 2015–2025, for 14 classes, from task 07's run on the 50,989 counted boundaries (every type under the vertex cap). Zero rows are left out: a counted place with no row for a class has 0 km².
- **Intact** is `none` plus `water`, as a percent of the sum of every class in the year (`intactShare()` in `src/places/stats.ts`). The profile's ring, `PlaceIntactToken.vue`, reads the place's 2025 rows with `loadIntactShare()`.
- **Reading every place through the views is too slow.** `place_crops_percent` took 69 s through `place_stats_preferred`, so it is a materialized view, unique on `place_id`, refreshed by `refresh_place_crops_percent()` (security definer, `service_role` only), which the ledger load calls (`20261223100000_crops_percent_materialized.sql`). A query on the hosted database for the 2025 dominant rows of every place timed out through the MCP today.
- **The list reads** (`20261219100000_designation_country_filter.sql`): `place_matched` holds the filters, and `place_window`, `place_window_count`, `place_rank`, `place_kept_ids`, `place_extent` and `place_filter_stats` call it or follow it. They take `p_crop_min` and `p_crop_max`, and sort by `cropland-desc` and `cropland-asc`. `place_filter_stats` returns 40 `cropland_bins`.
- **The frontend.** `PlacesFilterDialog.vue` has a Size section with a histogram and a range slider; it no longer shows a cropland range. `PlacesBarComponent.vue` offers the cropland sorts for conservation areas only (`sizeOnly`). `PlaceCard.vue` is 112 px high with a thumbnail, name, type, country and an area tag. `src/places/api.ts` maps the read rows.
- **The load** (`stats/run.py` in naturewatch-analysis) calls `refresh_place_crops_percent()` only for `--columns ledger`. With `--columns pressure` it refreshes nothing.

## Decided

The user chose these on 24 December 2026:

- **One filter: Intact.** A range in the Filters dialog with a histogram, as Size has, and two sorts, Intact highest first and lowest first.
- **No weighted score in this task.** Nothing uses it yet, so the score and its weights table go to the parcel's Deferred section, for Pressure and Cores.
- **Every place type** gets the ring, the filter and the sorts, because the dominant pressure counted all of them.

## Do this

### naturewatch-app

1. **The migration**, `supabase/migrations/<timestamp>_intact_filter.sql`:
   - `place_intact_percent`, a materialized view: one row a place with its latest dominant-pressure year and Intact percent, `100 × (none + water) / every class`, from `place_stats_preferred`. A place with no dominant rows has no row. A unique index on `place_id`, and the grants of `place_crops_percent`.
   - `refresh_place_intact_percent()`, as `refresh_place_crops_percent()`.
   - The list reads drop and come back with `p_intact_min` and `p_intact_max` (last, default null), an `intact_percent` column from `place_matched` and `place_window`, the sorts `intact-desc` and `intact-asc` in `place_window` and `place_rank` (places with no figure last), and 40 `intact_bins` from `place_filter_stats`. A range of 0–100 keeps every place, including those with no figure. Bodies are otherwise unchanged.
2. **The frontend**:
   - `api.ts` and `PlacesStore.ts`: the Intact range in the query and the applied filter, `intactPercent` on a list row, `intactBins` from the filter stats.
   - `PlacesFilterDialog.vue`: an Intact section after Size, a histogram and range slider in percent, with the end values typed as Size has. The live count follows it. Clear all resets it.
   - `PlacesBarComponent.vue`: the two Intact sorts, for every type.
   - The ring: `PlaceIntactToken.vue` takes a share as a prop, so a card does not read stats itself, and gets a small size. `PlaceCard.vue` shows it at the card's right edge when the row has a figure, with the same label and hover as the profile's ring. The profile keeps its own read.
3. **Tests**: a local `supabase db reset`, `records_fixture.sql` with a check of the Intact percent (water counts as Intact, a place with no rows has none), the `supabase/tests` pytest, and Vitest for the dialog's Intact range, the sorts, the card's ring and the api mapping. Run `npx vitest run src/places src/catalog src/components src/store`, `npm run type-check` and `npm run lint`.
4. **Docs**: `docs/database/design.md` (`place_intact_percent`, its refresh, the new parameters), the blueprint's §1 reads paragraph, `docs/user/using-the-map.md` (the Intact filter, sorts and the ring on cards), and `docs/user/data.md` only if what Intact means needs a line for the list. In the parcel: move the weighted score and its weights table to Deferred, and reword task 10's goal line to what was built.
5. **Hosted**: after the user's go, apply the migration, time each list read as `anon` with and without an Intact range (each under 3 s, the view under 100 ms), and make one list call to warm the list after the view is built.
6. **Browser check** on `localhost:5173` against the hosted database, wide and narrow: the list with rings on conservation areas, a recognition type and ecoregions; the Intact filter at least 80%, with the count and the map's kept places; both sorts. Report any console errors.

### naturewatch-analysis

7. **The load**: with `--columns pressure`, `load` calls `refresh_place_intact_percent()` after it sets the selections, as the ledger load calls `refresh_place_crops_percent()`. A test that the pressure load asks for that refresh and the ledger load does not. Note it in `stats/README.md`, "Dominant pressure". Nothing is run on Batch.

## Cost

No Batch or Earth Engine work. The view adds one row a place, a few MB on the hosted database.

## Do not

- Do not add a weighted score, a weights table, or a share for each class.
- Do not change the ledger or dominant-pressure rows, or count anything.
- Do not change the profile's Landscape tab or its ring's read.
- Do not bring the cropland range back into the dialog.
- Do not deploy to production.

## Done when

- The migration is applied locally and on the hosted database, and the list reads stay under 3 s as `anon`.
- The places list filters and sorts by Intact for every type, and its cards show the ring.
- The pressure load refreshes `place_intact_percent`, with its test.
- The tests pass, the browser check shows what step 6 lists, and the docs and the parcel are updated.
- The task is archived on this branch.

## Result (24 December 2026)

- Migration `20261224110000_intact_filter.sql` applied on the hosted database in 2 min 41 s. `place_intact_percent` holds 51,104 places, all for 2025, 4.7 MB.
- Warm anonymous timings: window 0.75–0.79 s, with an Intact range or sort 0.76–0.77 s; count 0.74 s; rank 0.8 s; kept ids 0.73 s; extent 1.15 s; filter stats 1.4–1.5 s; the view 5 ms.
- Three or more list reads at once slowed each past 1.5 s, so the app runs at most two at once and counts the dialog's draft after a 250 ms pause.
- Hansen's datamask is no data over the high Arctic and remote oceanic islands, so Intact read about 0% there. `20261224120000_intact_area_estimate.sql`, applied in 2 min 55 s, estimates it as the area less the pressures where the classes cover under 90% of the boundary: 107 places, the Azores ecoregion from 0% to 89.6%. The profile does the same and says so under the chart. A rebuild with a second land mask is in the parcel's Deferred section.
- Browser check: three clean runs out of four. The first page load after 30 idle minutes timed out on filter stats; that is in the parcel's Deferred section.

## How to work

Follow `CLAUDE.md` in each repo. Here, branch `feat/task-10-pressure-filter` from `develop`, with one pull request into `develop`. In naturewatch-analysis, branch `feat/task-10-pressure-filter` from `main`, with one pull request into `main`. Each links the other. Serve the preview on `localhost:5173`. Read the `dataviz` skill before drawing the histogram or the ring.
