# Parcel: Management Units

Cleans up overlapping conservation areas before the first full stats run. Each piece of protected land shows as the unit that manages it today, and every other legal designation on it is kept.

*Defined 17 December 2026. It can run beside [Crop Years](../archive/parcels/crop-years.md) and tasks 01–04 of the [Stats Ledger](stats-ledger.md), and finishes before Stats Ledger task 05, the first run. It follows [Shaping Boundaries](../archive/parcels/shaping-boundaries.md), which built the overlap links and the replacement boundaries used here.*

## Goal

The map and the places list show management units, with almost no overlap between them. A unit's profile lists its additional designations. Records that are out of date are replaced or redrawn. A visitor can still see every area of one designation in one country.

## The problem

Two causes look the same on the map and need different fixes:

- **Out-of-date records.** In the WDPCA release of October 2026, Selous G.R. is 41,309 km² and holds 76% of Nyerere National Park, which was cut from it. OpenStreetMap has Selous at 17,966 km², beside Nyerere.
- **Layers of law.** North Dartmoor, a Site of Special Scientific Interest (SSSI), lies inside Dartmoor National Park. Both are real.

On 17 December 2026, 4,302 `overlaps` links between conservation areas wait as `proposed`. They involve 5,762 of 39,452 published areas.

| Shape | Pairs |
| --- | --- |
| Nested: 90% or more of one inside the other | 2,973 |
| Partial: 50–90% of the smaller one | 1,013 |
| Nearly the same: 90% or more of both | 316 |

## Design

- **The role of an area** is [decision record 25](../database/decisions.md#25-management-units-and-additional-designations): a tag on the place, with the unit it sits on read from the confirmed `overlaps` links.
- **Roles come from rules, with exceptions by hand.** A rule names a country, two designations, a minimum share, and which of the two is the additional one. "The largest wins" does not work: an Indian Eco Sensitive Area covers hundreds of reserve forests.
- **Large, loosely protected areas are decided per designation.** An Eco Sensitive Area may become an additional designation, while a Zambian Game Management Area stays a unit. Where both are real units, the overlap stays. Boundaries are not cut to remove it.
- **An area that no longer exists is replaced.** It is hidden with the reason "Replaced by <name>", and its link stays.
- **An area that changed shape is redrawn** through `submit_boundary` and `approve_boundary`.
- **WDPCA stays the base, improved from other sources but never from OpenStreetMap** ([decision record 26](../database/decisions.md#26-boundary-sources-wdpca-and-contributions)). A redrawn boundary comes from WDPCA itself, an official source, or an upload, under a licence that allows redistribution. Stale records are found from WDPCA alone. OpenStreetMap is only counted by country, to judge the fallback.

## Open questions

- **Permission from UNEP-WCMC.** The user asked on 18 December 2026 whether the WDPCA can be served as vector tiles from a public bucket, and whether a corrected boundary from an official source may be shown. If they refuse, Nature Watch moves to OpenStreetMap plus contributions (record 26). Before task 04, check whether they have answered.
- **Areas WDPCA lacks**, such as a Ugalla River Game Reserve of about 7,600 km² that OpenStreetMap has. The app has no way to add a place, and such an area can only come from another source than OpenStreetMap. Task 05 lists the ones it finds in official sources, and the user decides.

## Deferred

- Overarching areas managed as one project: [Project Areas](project-areas.md).
- Countries as places. The country filter reads the stored country codes.
- SSSIs and other areas under 10 km², which are not stored.
- The terms for contributed boundaries, and the column that records how each was made (record 26). Written when uploads open beyond admins.
- Pairs that overlap by less than half of the smaller area. They were never loaded. On 19 December 2026, 2,267 remain between two management units: 480 at 25–50% and 1,787 at 1–25% (task 06).
- Rules for the 71 countries with fewer than 20 overlap links. Their 345 links stay in the review queue (19 December 2026).
- Clipping a loose area, such as a hunting reserve, around the stricter units inside it. The user considered it on 19 December 2026 and chose to make the loose area an additional designation for now (record 25).
- Borena National Park, Ethiopia: WDPCA maps 45,821 km², which looks like the former Borena Controlled Hunting Area. Its links stay proposed until EWCA or Oromia supplies a boundary under a licence that allows publishing.
- A current boundary per source, beside the preferred one (record 26). Built with the first import of a new WDPCA release, so that it updates the WDPCA version without replacing a redraw.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request in each repo it names, into `develop` in naturewatch-app or `main` in naturewatch-analysis. Task files are written when a task starts.

- [x] [Task 01 — Roles and decisions](../archive/tasks/task-01-area-roles.md) — naturewatch-app
  - *Goal:* Add `area_role` and its admin RPC. `review_overlap` gains **Additional designation** and **Replaced by**, both with undo. The default list, filter charts and map leave out additional designations, and search still finds them. The map hides them by id until task 07. A unit's profile lists its additional designations, and a designation's profile names its units. Run the tests and a browser check.
- [x] [Task 02 — Designation and country filter](../archive/tasks/task-02-designation-country-filter.md) — naturewatch-app
  - *Goal:* The Places filter has Designation and Country, on the list and the map. Choosing a designation also shows the additional ones. On the hosted data of 17 December 2026, SSSI in the United Kingdom gives 287 areas. Run the tests and a browser check.
- [x] [Task 03 — Evidence for out-of-date records](../archive/tasks/task-03-out-of-date-records-evidence.md) — naturewatch-app
  - *Goal:* Load WDPCA `STATUS_YR` and `STATUS`, which are stored empty today. A read-only script flags overlapping records that look out of date, from WDPCA alone. A count shows how far OpenStreetMap covers each country. Write decision record 26 on boundary sources.
- [x] [Task 04 — United Kingdom: layers of law](../archive/tasks/task-04-uk-layers-of-law.md) — naturewatch-app
  - *Goal:* Add the rules file and a script that first reports what the rules would do, then applies them. The user reads the report and approves the hosted run. Dartmoor and Exmoor list their SSSIs and nature reserves, and standalone SSSIs stay units.
- [x] [Task 05 — Tanzania: out-of-date records](../archive/tasks/task-05-tanzania-out-of-date-records.md) — naturewatch-app
  - *Goal:* Build the side-by-side boundaries of record 26. Decide all 51 pairs: replaced, redrawn, additional designation, or both are units. Redrawn boundaries come from WDPCA, an official source or an upload, and pass the boundary checks. Selous and Nyerere no longer overlap, apart from slivers.
- [x] [Task 06 — Other countries](../archive/tasks/task-06-other-countries.md) — naturewatch-app
  - *Goal:* After the user has checked tasks 04 and 05, write rules for the most common designation pairs, country by country, and apply each batch after approval. Pairs that no rule covers stay in the review queue. Compute the overlaps again and report what remains.
- [ ] [Task 07 — Tiles with the role](../tasks/task-07-tiles-with-role.md) — both repos
  - *Goal:* Add `area_role` to the protected-area tiles, estimate the cost, stop for approval, and rebuild once. The map then filters on the role instead of a list of ids. Run the tests and a browser check.

## Done when

The default map and list show management units only, and the overlaps left between units are reported and accepted by the user. Every additional designation is listed on a unit's profile and found by the filter. Hosted writes and the tile rebuild were approved first. The tests pass. No production deploy.
