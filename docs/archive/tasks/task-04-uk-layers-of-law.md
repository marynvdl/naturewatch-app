# Task 04 — United Kingdom: layers of law

Parcel: [Management Units](../../parcels/management-units.md).

Repository: naturewatch-app. Start from `develop`. Task 03 merged in #537.

## Goal

- A rules file says which designation becomes an additional designation of which, by country, with a minimum share.
- A script reports what the rules would do in a country, and then applies them through `review_overlap`.
- The user reads the United Kingdom report and approves the hosted run.
- Dartmoor and Exmoor list their SSSIs and nature reserves. A standalone SSSI stays a unit. Pairs that no rule covers stay in the review queue.

Done on 18 December 2026. `apply GBR` ran on hosted after the user approved it: 197 links made an area an additional designation and 44 were kept, so 186 areas left the default list (39,452 to 39,266). 26 UK links stay proposed: 15 below 75%, and 11 that no rule covers. In the Cairngorms, the SSSIs inside a National Scenic Area hang from both the park and the NSA.

## Facts already stored

From the code and the hosted database, on 18 December 2026:

- **The UK links.** 267 `overlaps` links with a published UK conservation area on either side, all `proposed`. Each has `subject_coverage` and `object_coverage`, the share of each end inside the other. By the designation that lies more inside the other:

  | Inner | Outer | Pairs | 90% or more inside | 75–90% |
  | --- | --- | --- | --- | --- |
  | SSSI | National Park | 73 | 67 | 3 |
  | SSSI | AONB | 31 | 27 | 3 |
  | Nature Reserve | SSSI | 22 | 15 | 5 |
  | Nature Reserve | National Park | 21 | 21 | 0 |
  | SSSI | National Scenic Area | 18 | 12 | 3 |
  | NNR | SSSI | 17 | 12 | 3 |
  | SSSI | NNR | 15 | 6 | 7 |
  | NNR | National Park | 13 | 13 | 0 |
  | SSSI | Nature Reserve | 10 | 2 | 3 |
  | NNR, Nature Reserve, ASSI | AONB or NSA | 26 | 24 | 0 |
  | Others, 9 kinds | | 21 | | |

  The others include National Scenic Areas inside National Parks, Wildland reserves, one Regional Park, and pairs of the same designation.
- **Spellings.** WDPCA writes both "Area of Outstanding Natural Beauty" and "Area Of Outstanding Natural Beauty", and both "Nature Reserve" and "Nature Reserves". "Area of Special Scientific Interest" is the Northern Irish SSSI.
- **Dartmoor and Exmoor.**
  - Dartmoor holds North, South and East Dartmoor and Holne Woodlands (SSSIs), and Trowlesworthy (Nature Reserve), each 100% inside. Trowlesworthy is also 84% inside South Dartmoor.
  - Exmoor holds North Exmoor, South Exmoor and Exmoor Coastal Heaths (SSSIs), Holnicote (Nature Reserve), and Dunkery & Horner Wood (NNR), each 99% or more inside.
- **`review_overlap(link, 'additional_designation', place)`** confirms a proposed link and makes the given end an additional designation. The other end must be a published management unit. `keep` confirms the link and changes no role. `undo` reverses both. It checks `has_role('admin')`, which reads `auth.uid()`, and records the admin in `reviewed_by`.
- **`set_area_role`** accepts an area that is already an additional designation, if it has a confirmed link to a unit. So one area can be an additional designation of two units.
- **The connection.** `import_wdpa.open_connection()` gives the owner, locally through `DATABASE_URL` or on hosted through a short-lived login role from `SUPABASE_ACCESS_TOKEN`. `find_stale_records.py` uses it.

## Decided

With the user, 18 December 2026:

- **UNEP-WCMC** has not answered. Task 04 changes roles and links only, not boundaries or tiles, so it goes on.
- **National Parks, AONBs and National Scenic Areas are units.** The SSSIs, ASSIs, NNRs and nature reserves inside them become their additional designations.
- **Between SSSIs, ASSIs, NNRs and nature reserves, the inner one is added.** Whichever lies inside the other by the minimum share becomes its additional designation, whatever its type.
- **The minimum share is 75%** of the additional designation inside the unit.

These follow from the above and are for the user to confirm with this file:

- **Rules run in order, outer designations first**: National Parks, then AONBs and NSAs, then the reserves and SSSIs among themselves. A rule applies only while the outer end is still a published management unit. So Trowlesworthy becomes an additional designation of Dartmoor, not of South Dartmoor.
- **Two additional designations of the same unit** keep their link to each other with `keep`, as Trowlesworthy and South Dartmoor do. Both laws apply, and the link leaves the review queue.
- **When both ends pass the share**, as near duplicates do, the smaller area becomes the additional designation.
- **No rule for** National Scenic Areas inside National Parks, AONBs inside AONBs, NNRs inside NNRs, Wildland reserves, or the Regional Park. Their pairs stay `proposed` for a decision by hand or a rule in task 06.
- **Exceptions by hand** are a list of link ids in the rules file that no rule touches. It starts empty, and is filled only if the report shows a pair that a rule gets wrong.
- Matching on designation ignores case, and the rules list each spelling WDPCA uses.

## Do this

1. **The rules, `supabase/area_role_rules/gbr.json`.**
   - `country`, `min_share` (0.75), `exceptions` (link ids), and `rules` in order. Each rule names the unit's designations, the additional designation's designations, and a label for the report.
   - A rule whose two lists are the same set adds whichever end lies inside the other.
2. **The script, `supabase/apply_area_rules.py`.**
   - `report ISO3` is read-only. It reads the country's proposed `overlaps` links between published conservation areas, with both ends' names, designations, areas and coverage. It works through the rules in order, keeping track of the roles each step would set. It writes `area_rules_<iso3>.csv`, one row per link with the decision (`additional_designation`, `keep`, or none), the rule, and which end is added. It also writes `area_rules_<iso3>.json`, with counts by rule and by decision, the pairs no rule covers grouped by designation pair, and the units each additional designation would hang from. Both go to `AREA_RULES_WORK_DIR`.
   - `apply ISO3` makes the same decisions again from the live data, and refuses if they differ from the last report's CSV. In one transaction it sets `request.jwt.claims` locally to the admin's user id, from `ADMIN_USER_ID`, and calls `review_overlap` for each link in order. Any error rolls back the whole run. It prints the counts and writes `area_rules_<iso3>_applied.csv` with the link ids, for an undo.
   - The decisions are a pure function of the links and the rules, tested without a database.
3. **Run `report GBR`** on hosted (read-only). Put the counts in the pull request, with Dartmoor, Exmoor, five rows checked by hand, and the pairs left uncovered. Stop for the user to read the report and approve the hosted run.
4. **Hosted.** After approval, run `apply GBR` from the laptop with `SUPABASE_ACCESS_TOKEN`. Then check read-only:
   - Dartmoor's and Exmoor's additional designations are the ones listed above.
   - Every additional designation has a confirmed link to a published unit.
   - A standalone UK SSSI, one with no `overlaps` link, is still a unit.
   - As `anon`, the default list's count has fallen by the number of new additional designations, and SSSI in the United Kingdom still gives 287 in the Designation filter.
5. **Tests.**
   - `test_apply_area_rules.py`, on fixtures with no network: each rule kind, the minimum share at and below 75%, the order of rules and a chain like Trowlesworthy, `keep` between two additional designations, the smaller end of a near duplicate, case and spelling, an exception, and a pair no rule covers.
   - `test_apply_area_rules_local.py`, on the local database: `apply` on a few copied places sets the roles and links through `review_overlap`, refuses a report that no longer matches, rolls back on an error, and each link can be undone.
   - The existing area role and overlap review tests.
6. **Docs.** In `supabase/README.md`, how to run the report and apply it. In `docs/database/design.md`, under §4.5, one line saying roles can also be set in bulk from a rules file, through `review_overlap`.

## Do not

- Do not decide Tanzanian links, or links from other countries, or hide or redraw any place. Those are tasks 05 and 06.
- Do not add a migration, a relationship type, or a new admin function. The script uses `review_overlap`.
- Do not change the app's screens, rebuild tiles, or change naturewatch-analysis.
- Do not run `apply` on hosted before the user has read the report and approved it.

## Done when

- The rules file and the script are merged, and the tests pass.
- The user has read the UK report, and `apply GBR` has run on hosted after approval.
- Dartmoor and Exmoor list their SSSIs and nature reserves, standalone SSSIs stay units, and the pairs no rule covers are still in the review queue.
- The task is archived on this branch.

## How to work

- If the report shows a rule doing something wrong in more than a handful of pairs, stop and ask before adding exceptions.
- To undo a run, call `review_overlap(link, 'undo')` for the links in the applied CSV, in reverse order, as the admin.
