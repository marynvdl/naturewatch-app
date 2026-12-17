# Task 01 — Roles and decisions

Parcel: [Management Units](../../parcels/management-units.md).

Repository: naturewatch-app. Start from `develop`.

## Goal

A conservation area is a management unit or an additional designation ([decision record 25](../../database/decisions.md#25-management-units-and-additional-designations)). An admin decides it on the Related tab, in one click, and can undo it. An additional designation leaves the default map and list. It is still found by search, and it is listed on its unit's profile. An out-of-date area can be hidden as replaced by another.

No place changes role in this task. The migration makes every conservation area a management unit. The United Kingdom and Tanzania follow in tasks 04 and 05.

Done on 17 December 2026. The migration was applied to hosted after the user approved it. All 39,521 stored conservation areas are management units, and the 39,452 listed ones are the same as before. With 3,000 made-up ids in the map filter, panning was as fast as with one, so task 07 can stay last.

## Facts already stored

From the code and the hosted database on 17 December 2026:

- **Areas.** 39,452 published conservation areas, 5 withdrawn, 64 merged. All 4,302 active `overlaps` links are derived and `proposed`.
- **`review_overlap(link, decision, hide_place)`** (`20261210100000_overlap_review.sql`) takes `keep`, `not_related`, `same_place`, and `undo`. Same place hides the place on the card, with the reason "Same place as <name>", and leaves its boundary out of Stats. `undo` recognises that reason and reverses it. It works on derived links only.
- **A confirmed link can be rejected or retired** with `set_place_relationship`, and a place hidden with `set_place_publication`. Neither knows about roles.
- **Every list read goes through `place_matched`**: `place_window`, `place_window_count`, `place_rank`, `place_kept_ids`, `place_extent`, and `place_filter_stats`. It reads `listed_places`, or `places_in_extent` when the list is limited to the view. With no type chosen, search reads `listed_places` itself (`loadPlaceSearchWindow`).
- **`listed_places` is also read by the Stats Pipeline** (`stats/cropland.py` in naturewatch-analysis) and the photo queue, so it must keep the additional designations.
- **The map** leaves out withdrawn places by id (`withdrawn_place_ids()`, `withdrawnFilter()` in `usePlaceBoundaries.ts`), because the tiles change only when rebuilt. The conservation areas an open Related tab lists are drawn whatever the list shows (`shownAreaIds`).
- **`PlaceCard`** shows the type, country, and area, not the designation.
- **`places`** has `set_updated_at` on every update, and `audit_places_publication` on changes to publication.

## Decided

With the user, 17 December 2026: the model in record 25. These follow from it and the code, and are for the user to confirm with this file:

- **The decision acts on the place on the card**, as Same place does. On Dartmoor's Related tab, North Dartmoor's card makes North Dartmoor an additional designation of Dartmoor. To decide the other way round, open the other place.
- **A proposed overlap between two conservation areas has four buttons:**

  | Button | What it does |
  | --- | --- |
  | Keep both as they are | Both stay management units |
  | 🍃 is an additional designation of 🌳 | The place on the card becomes an additional designation of this unit |
  | 🍃 is replaced by 🌳, hide it | The place on the card is hidden, with the reason "Replaced by <name>" |
  | Not related | As today |

- **Search finds an additional designation, and browsing does not.** The list leaves them out while the search box is empty. With a search, they are in the results and the count. The filter charts take no search, so they always leave them out. An admin's review filters also keep them, so every proposed link can be reached.
- **Both profiles show the link on Related**, in groups of their own: **Additional designations** on the unit, and **Additional designation of** on the other. Their cards show the designation.
- **Opening an additional designation draws its outline**, and an open Related tab draws the ones it lists, in view mode only.
- **Changed on 17 December 2026, after the user tried it.** The decisions and shares show a green tree for the open place and a blue leaf for the one on the card, not "this place" and "it". The tree is in the heading and the leaf on the card (`PlaceMark.vue`). The tooltip and the screen reader text give the names. In Edit mode the Related tab no longer draws the additional designations, so a decision is seen on the map. In a search, their cards have an **Additional designation** tag. Same place is gone: Replaced covers a duplicate too, and no hosted link used it.

## Do this

1. **Migration `20261218100000_area_roles.sql`.**
   - `places.area_role`: text, `management_unit` or `additional_designation`. A CHECK sets it for a conservation area and leaves it null for every other type. A trigger fills in `management_unit` when a conservation area is added or a place becomes one. The backfill keeps `updated_at` as it is. Changes are audited.
   - `review_overlap` gains two decisions, for a proposed `overlaps` link between two conservation areas:
     - `additional_designation`: confirms the link and sets the role of the given end. The other end must be a published management unit.
     - `replaced`: confirms the link, hides the given end with "Replaced by <name>", and leaves its boundary out of Stats.
     - `undo` reverses both. An additional designation becomes a unit again unless another confirmed link still joins it to a unit.
   - `set_area_role(place, role)`, admin only. Setting `additional_designation` needs a confirmed `overlaps` link to a published management unit.
   - **No designation is left without a unit.** Triggers on `places` and `place_relationships` refuse a change that would do that: hiding, merging or re-roling its last unit, or rejecting or retiring the last link. The message names the designation and says to make it a management unit first.
   - `place_summaries` and `listed_places` gain `area_role`, as the last column. `places_in_extent` returns it. `place_matched` applies the search rule above. `listed_places` keeps every row it has today.
   - `additional_designation_ids()`: the published ones, for `anon` and `authenticated`, as `withdrawn_place_ids()` does.
2. **Map.** `PlacesStore` holds the ids, read once per page load and again after a decision. `usePlaceBoundaries` leaves them out of the list's places only, so a Related set, a hover, and a selection still draw.
3. **Related tab.** The two groups in `api.ts` (`groupByRelationship`), for view and edit mode. `PlaceCard` takes an optional designation, used in these groups. The new buttons in `PlaceLinksEditor.vue`.
4. **Status tab.** For a conservation area, one line gives its role. An additional designation has **Make it a management unit**. A unit with a confirmed overlap to another unit has **Make it an additional designation**. Other units have no button.
5. **The open list.** An area made an additional designation leaves it at once. The no-type search needs no change: it runs only with text in the box.
6. **Tests.**
   - **pytest**, in `test_area_roles_local.py`: the backfill and the trigger, each decision and its undo, undo with a second unit, each refusal, a non-admin, a visitor's list and search, the review filters, and `listed_places` unchanged. Run the existing overlap, cleanup, relationship and merge tests.
   - **vitest**: the buttons, the groups, the Status line, the map filter with a Related set, and the open list.
   - The catalog suite, the full vitest suite, `npm run type-check`, and `npm run lint`.
7. **Browser check** on the local stack, wide and narrow, with Dartmoor, North Dartmoor, South Dartmoor, and one standalone SSSI copied read-only from hosted and removed afterwards.
   - Make North Dartmoor an additional designation. It leaves the map and list, search finds it, and Dartmoor's Related tab lists it and draws it.
   - The standalone SSSI stays on the map.
   - Try to hide Dartmoor, read the message, then undo.
   - Every control that is there today is still there.
   - Draw the map with 3,000 made-up ids in the filter, about what task 06 may reach, and note whether it slows.
8. **The user tries it** on `http://localhost:5173` against the local stack, before the pull request.
9. **Docs.**
   - `docs/database/design.md`: §4.1 the column, §4.5 the decisions and the guard, §6 the new functions.
   - `docs/blueprint.md`: what the list and the map leave out.
   - `docs/user/using-the-map.md`: the buttons, the two groups, the Status line, and search. `docs/user/data.md`: what an additional designation is.
10. **Hosted.** `supabase db push --linked --dry-run`, then push only after the user approves. Check that all 39,452 published areas are management units, the list count is unchanged, and `additional_designation_ids()` is empty.

## Do not

- Do not give any hosted place a role other than management unit, or decide any hosted link.
- Do not add the designation and country filter (task 02), rules or bulk decisions (tasks 04 and 06).
- Do not rebuild tiles or change naturewatch-analysis.
- Do not remove rows from `listed_places`, or change Stats eligibility for an additional designation.
- Do not add a relationship type.

## Done when

- The migration is applied to the local and hosted databases, and the hosted map and list show what they did before.
- On the local stack, the browser check's steps all work, and each decision can be undone.
- The tests, type check, lint, and browser check pass, and the user has tried it.
- The docs are updated, and the task is archived on this branch.

## How to work

- If the map slows with 3,000 ids, stop and ask. Task 07, which puts the role in the tiles, may need to come before task 06.
- The app reads the new column and functions, so the hosted migration goes in before the pull request merges.
