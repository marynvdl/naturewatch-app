# Task 02 — Designation and country filter

Parcel: [Management Units](../../parcels/management-units.md).

Repository: naturewatch-app. Start from `develop`. Task 01 merged in #532.

## Goal

The filter dialog gets a **Country** and a **Designation** field. The list, its count, the size chart, and the map keep only the places that match, together with the rest of the filter. Choosing a designation also shows the additional designations, so a visitor can see every area of one designation in one country. On the hosted data of 17 December 2026, Site of Special Scientific Interest in the United Kingdom gives 287 areas.

## Facts already stored

From the code and the hosted database on 17 December 2026:

- **Designations.** The 39,452 listed conservation areas have 948 designations, and none is empty. 25 names are stored in two spellings that differ only in capitals, which leaves 923. The recognition types have few: Natura 2000 has 8, Ramsar 4, and most others 1 or 2.
- **Countries.** Every listed conservation area and recognition has at least one code. `listed_places.iso3` is text, with several codes joined by `;`: 1 conservation area and 21 recognitions have more than one. `COUNTRY_NAMES` (`src/places/countryNames.ts`) has the English names.
- **United Kingdom.** 287 Sites of Special Scientific Interest, and 16 Areas of Special Scientific Interest, a separate designation. Area of Outstanding Natural Beauty has 36 areas in one spelling and 4 in the other.
- **The list reads.** `place_window`, `place_window_count`, `place_rank`, `place_kept_ids`, and `place_extent` go through `place_matched`. `place_filter_stats` reads `listed_places` itself. `place_matched` leaves out additional designations unless there is a search or an admin's review filter (`20261218100000_area_roles.sql`). `places_in_extent` already returns the designation, `iso3`, and `area_role`.
- **The map** keeps places by id (`PlacesStore.keptPlaceIds`, from `place_kept_ids`) while ecoregions, photos, or a review filter apply. It then skips its own filter on additional designations, because the database has chosen the ids.
- **Size of an id list.** India has 7,943 conservation areas and the United States 5,152. Task 01 tried 3,000 ids without slowing. The largest ecoregion has 1,153.
- **The Ecoregion field** (`PlaceEcoregionsField.vue`) is the pattern: a reka-ui Combobox with its suggestions inside the dialog, and removable tags.

## Decided

With the user, 17 December 2026:

- **Country** shows for Conservation areas and every recognition type. **Designation** shows only while Conservation areas is listed. Neither shows for Ecoregions.
- **Designation suggestions follow the chosen countries, with counts.** With a country chosen, focusing the field lists that country's designations, most common first, and typing narrows them. With none, typing searches them all. Each has its number of areas, additional designations included.
- **Spellings that differ only in capitals are one entry**, shown in the most common spelling. Stored names do not change.

These follow from the above and the Ecoregion filter, and are for the user to confirm with this file:

- More than one country or designation can be chosen. A place matches when it has any of the countries and any of the designations.
- A country alone keeps management units only. Additional designations join the results only when a designation is chosen.
- The order in the dialog is Size, Country, Designation, Ecoregion.
- Both are kept when the place type changes. A kept designation does not apply while Conservation areas is off, or to a recognition listed beside it: with Conservation areas and Ramsar both on, the designation narrows the conservation areas and leaves the Ramsar sites. Neither applies to a search with no type chosen, as with ecoregions.
- Removing a country keeps a chosen designation, even if no area then matches. The button's count shows it.
- The counts in the suggestions follow the countries only, not the size range, ecoregions, or **In view**.

## Do this

1. **Migration `20261219100000_designation_country_filter.sql`.**
   - Drop and recreate `place_matched`, `place_window`, `place_window_count`, `place_rank`, `place_kept_ids`, `place_extent`, and `place_filter_stats`, each with two last parameters: `p_iso3 text[] default null` and `p_designations text[] default null`. Null or empty keeps every place. Bodies, sorts, limits, security, comments, and grants otherwise stay as they are.
   - A country matches any code in `iso3`. A designation matches without regard to capitals or spaces at the ends, and applies to conservation areas only.
   - A chosen designation also lets additional designations through, in `place_matched` and `place_filter_stats`.
   - `filter_designations(p_iso3 text[] default null)`: each designation of the listed conservation areas in those countries, in its most common spelling worldwide, with its count, most common first. For `anon` and `authenticated`.
2. **Reads, `src/places/api.ts`.** The window, rank, count, kept ids, extent, and stats queries take `countries` and `designations`. Add `loadDesignations(countries)`.
3. **Store, `PlacesStore.ts`.** `countriesKept` and `designationsKept`, set by `applyFilter`, cleared by `clearFilter`, and part of `filtering`. `keptPlaceIds` is also read while either applies. `applyFilter` takes one object instead of a seventh positional argument. Update its callers.
4. **Dialog.** `PlaceCountriesField.vue` and `PlaceDesignationsField.vue`, in the Ecoregion field's style. Move the shared combobox and tags into one component that all three use, with no change to how the Ecoregion field looks or works. The live count and **Clear all** cover both fields.
5. **List and map.** `PlacesBarComponent.vue` and `usePlaceBoundaries.ts` pass the applied values. An additional designation that a designation filter finds has its **Additional designation** tag, as in a search.
6. **Tests.**
   - **pytest**, in `test_designation_country_filter_local.py`: each read with a country, a designation, and both; a place with two countries; the two spellings; an additional designation found by its designation but not by its country alone; recognitions left alone by a designation; `filter_designations`; and a read with neither, unchanged. Run the existing ecoregion filter, area roles, overlap review, photo queue, and cleanup tests.
   - **vitest**: the two fields, the store, the dialog, the arguments passed, the map filter, and keeping both across types.
   - The catalog suite, the full vitest suite, `npm run type-check`, and `npm run lint`.
7. **Browser check** on the local stack, wide and narrow.
   - Choose the United Kingdom, then Site of Special Scientific Interest. The count, list, and map agree.
   - Make one of them an additional designation. It stays with the designation chosen, and leaves with the country alone.
   - Switch to Ramsar: the country stays, and the designation does not apply.
   - Every control that is there today is still there.
   - Pan and zoom with 8,000 ids in the map filter, about what India gives, and note whether it slows.
8. **The user tries it** on `http://localhost:5173` against the local stack, before the pull request.
9. **Docs.**
   - `docs/user/using-the-map.md`: the two fields, in the Filter paragraph.
   - `docs/database/design.md`: the new parameters and `filter_designations`, where the list reads are described.
10. **Hosted.** `supabase db push --linked --dry-run`, then push only after the user approves. Then check read-only as `anon`: the default list's first 50 ids and count are unchanged, Site of Special Scientific Interest in GBR gives 287, and how long the India and the designation reads take.

## Do not

- Do not give any hosted place another role, or decide any hosted link.
- Do not change a stored designation or country, or merge designations that differ by more than capitals.
- Do not make countries places.
- Do not rebuild tiles or change naturewatch-analysis.
- Do not add the fields to Ecoregions, or to the search with no type chosen.

## Done when

- The two fields work as described on the list, count, chart, and map, and the hosted check gives 287.
- A read with neither field returns what it did before.
- The tests, type check, lint, and browser check pass, and the user has tried it.
- The migration is applied to hosted, the docs are updated, and the task is archived on this branch.

## How to work

- If the map slows with 8,000 ids, stop and ask. The country and designation could go into the tiles with the role in task 07.
- The app calls the new parameters, so the hosted migration goes in before the pull request merges. The parameters have defaults, so the app that is live now keeps working after it.
