# Task 07 — Related tab and cards

Parcel: [Backlog Bits](../../parcels/backlog-bits.md).

Repository: naturewatch-app. Branch `feat/task-07-related-tab-and-cards` from `develop`, and open one pull request into `develop`. Task 06 merged in #553.

## Goal

- In the Related tab in Edit mode, Add offers both directions of an additional designation. One click stores the link and sets the role.
- The role control moves from Status to the top of Related.
- In the Add window, the tree and leaf marks read the chosen link out, so it is clear which place recognises which.
- Cards in the places list show the designation.

## Facts already stored

From the code, on 21 December 2026:

- **An additional designation** follows [decision record 25](../../database/decisions.md#25-management-units-and-additional-designations). It is a confirmed `overlaps` link plus `places.area_role = 'additional_designation'`. `set_area_role(id, role)` refuses that role unless the place has a confirmed `overlaps` link to a published management unit (`has_management_unit`). `set_place_relationship(subject, type, object, status)` stores a link with a status. Neither needs a change, so this task has no migration.
- **The Add window** is in `src/components/PlaceLinksEditor.vue`. It reads "This place [link type] Place", with the link types from `LINK_CHOICES` in `src/places/api.ts`, and stores the link as confirmed. It shows no marks. `PlaceMark.vue` is the green tree for the open place and the blue leaf for the other place.
- **The role control** is in `src/components/PlaceStatusEditor.vue`: a line, "Management unit." or "Additional designation: on its unit’s profile and in search, not on the default map.", and a button, "Make it a management unit" or "Make it an additional designation". The button shows when the place is not hidden and either has a confirmed overlap with another unit (`placeStatus.onAnotherUnit`) or is already a designation. It calls `setAreaRole()` in `src/places/status.ts`.
- **The places list** in `src/components/PlacesBarComponent.vue` gives `PlaceCard` no `designation`, so its cards show the place type, such as "Conservation area". The list rows already carry `designation`. `PlaceCard` shows a designation in place of the type when one is given, as the Related cards do.

## Decided

The user chose these on 21 December 2026:

- **Both directions.** "Is an additional designation of" makes the open place a designation of the chosen unit. "Has additional designation" makes the chosen place a designation of the open unit.
- **The role line** sits at the top of Related in Edit mode, beside Add, with the same wording and button as Status has now.
- **The marks** are shown in the Add window: a line under the fields reads the link out, such as "🌳 Kruger recognises 🍃 Kruger to Canyons Biosphere".

## Do this

1. **Add a designation link.**
   - Add the two choices to the Add window's list, after Overlaps. They are only offered when both places are conservation areas, as `set_area_role` requires.
   - On Add, store a confirmed `overlaps` link with `setPlaceRelationship()`, then call `setAreaRole()` on the place that becomes the designation. If the role is refused, show the database's message in the window, and keep the stored link.
   - Afterwards, refresh the links and the status, as a decision on an overlap does.
2. **Move the role control.** Take the role line and button out of `PlaceStatusEditor.vue` and put them at the top of `PlaceLinksEditor.vue`, with the same rules for when the button shows. The status they need comes from the profile, as Status gets it now.
3. **Marks in the Add window.** Under the fields, once a place is chosen, show one line: the tree and the open place's name, the link type from the open place's side in lower case, then the leaf and the chosen place's name. Reverse choices, such as Recognised by, read the same way from the open place's side.
4. **Designation on list cards.** In `PlacesBarComponent.vue`, pass the row's `designation` to `PlaceCard`. A place without one keeps its type.
5. **Tests.**
   - Vitest for the editor: the two new choices store the link and set the role on the right place, and a refusal shows its message; the role line and button in Related; the marks line in the Add window.
   - Vitest for Status: no role line or button.
   - Vitest for the list: a card shows its designation, or its type without one.
   - The catalog suite, `npm run type-check` and `npm run lint`.
6. **Docs.** In `docs/user/using-the-map.md`: the two new link types and the marks line in the Add window, the role control in Related instead of Status, and list cards showing the designation.
7. **Browser check** on `localhost:5173`, wide and narrow:
   - The places list: conservation area cards show their designation.
   - As an admin against the local stack, in Edit mode: Related shows the role line. Add, choose "Is an additional designation of" and a unit: the marks line reads it out. Add makes the place an additional designation, and the line changes. Status no longer has the role.
   - Report any console errors.

## Do not

- Do not add a relationship type or a migration.
- Do not change the overlap decisions already in Related.
- Do not change what a visitor sees in Related.
- Do not deploy to production.

## Done when

- Both designation choices store the link and set the role in one click.
- The role control is in Related, not Status.
- The Add window reads the chosen link out with the marks.
- Places list cards show the designation.
- The tests pass, the browser check shows what step 7 lists, and the user docs describe the change.
- The task is archived on this branch.

## How to work

- Serve the preview on `localhost:5173`. The Mapbox token and the tiles only allow that origin.
- The local admin `browser-check-admin@example.test` is in the local database. Reset its password through the auth admin API for a fresh session.
