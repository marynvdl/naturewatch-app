# Task 05 — Tanzania: out-of-date records

Parcel: [Management Units](../../parcels/management-units.md).

Repository: naturewatch-app. Start from `develop`. Task 04 merged in #539.

## Goal

- Every boundary records its source, and a redrawn boundary keeps the WDPCA one beside it. This is how [decision record 26](../../database/decisions.md#26-boundary-sources-wdpca-and-contributions) is built.
- All 51 Tanzanian `overlaps` pairs are decided: replaced, redrawn, additional designation, or both are units. Each decision gives its reason and source.
- Selous is redrawn. It is taken from an official source if one with a suitable licence exists, or else cut from WDPCA. Selous and Nyerere no longer overlap, apart from slivers.
- The areas that WDPCA lacks and official sources list are reported for the user to decide.

Done on 18 December 2026, after the user approved the hosted run.
- The migration is on hosted, and `apply TZA` made 13 additional designations, 33 keeps and 2 replaced: Livingstone and Ndumbi Valley, by Kitulo.
- Selous is a WDPCA cut without Nyerere, at 17,823 km². It passed QC and is eligible, with 0.001 km² left in Nyerere. Its three redrawn links are retired, and no Tanzanian link is still proposed.
- The default list fell from 39,266 to 39,251 as `anon`.
- Kigosi National Park was made a forest reserve after Parliament's vote in June 2023, and WDPCA still lists it as a park. So Mamboto and Kigosi stay units until that record is fixed.
- No official source was found for Ugalla River Game Reserve.

## Facts already stored

From the code and the hosted database, on 18 December 2026:

- **The Tanzanian pairs.** 51 `overlaps` links have a published conservation area of Tanzania on either side, and all are `proposed`. By kind:

  | Kind | Pairs | Examples |
  | --- | --- | --- |
  | Selous and Nyerere, and the reserves between them | 5 | Nyerere 76% inside Selous. Lohombero/Luwengu 100% in Nyerere and 67% in Selous. North East Undendeule 99% in Nyerere and 100% in Selous. Lungonya 74% in Selous |
  | An older forest reserve or open area inside a newer national park | 9 | Mamboto in Kigosi (2019), Livingstone and Ndumbi Valley in Kitulo (2005), Zaraninge and Mangrove in Saadani, Ugalla North and Ugalla North O.A. in Ugalla River (2019), Ruiga River 73% in Burigi-Chato (2019), Kitunduweta 70% in Mikumi |
  | A forest reserve inside a game reserve | 6 | Rukwa in Rungwa River G.C.A., Ukanga in Lwafi-Nkamba, Songa in Swagaswaga, Lionja in Msanjesi, Wala River in Ugalla G.R. (N) |
  | A forest reserve or game reserve inside a GCA, Open Area or WMA, or two of those | 25 | Kilwa O.A. with four reserves, Lake Natron GCA with two, Loliondo GCA with two, Wami Mbiki WMA with two, Mlele G.C.A.(S) in Mlele GCA, Makame WMA with Irkishbor O.A. |
  | Near duplicates, 90% or more of both | 4 | Rungwa River GCA and Rungwa River G.C.A. (a game reserve), Muhuwesi GCA and Muhuwesi forest reserve, Mwambesi GCA and Mwambesi nature forest reserve, Ugalla North O.A. and Ugalla North |
  | Two reserves that partly overlap | 2 | Mangrove and Mangroves-Bagamoyo, Magombera 59% in Nyerere |

  The counts are a first sort. The report in step 4 gives the final ones.
- **Selous in WDPCA.** Selous G.R. has 41,309 km², `Designated` in 1905. Without Nyerere it has 17,823 km² (task 03).
- **Boundaries** (decision record 5, and database design §4.2). Each place has one `is_current`, approved boundary, and every read, the tiles and Stats use it. `submit_boundary(place_id, geojson, source_url, derived_from_boundary_id)` always stores source `sooty-earth-contributors`. `approve_boundary` makes a proposed boundary current and supersedes the last one, which stays stored. A new current boundary starts `unchecked`. `check_boundaries.py measure --unchecked` and `load --unchecked` check it.
- **Sources.** `sources` has `licence_id` and `source_kind` (`dataset`, `publication`, `platform`, `contributors`). `licences` has `requires_attribution`, `share_alike` and `allows_commercial`.
- **`review_overlap`.**
  - `replaced` confirms the link, and withdraws the given end with "Replaced by <name>".
  - `additional_designation` confirms the link and sets the given end's role.
  - `keep` confirms the link and changes no role, and `undo` reverses any of these.
  - `replaced` and `additional_designation` need the other end to be a published management unit.
  - `set_place_relationship(..., 'retired')` retires a link.
- **`apply_area_rules.py`** (task 04) reads `area_role_rules/<iso3>.json`. It reports its decisions, then applies them through `review_overlap` in one transaction as the admin, and refuses a report that no longer matches. The rules file has `exceptions`, a list of link ids that no rule touches.
- **On the map.** Withdrawn places are hidden by id at once (`usePlaceBoundaries.ts`). The tiles are built from the current boundaries, so a redrawn Selous draws only after the task 07 rebuild. Until then, the profile, the list and Stats read the new boundary.

## Decided

With the user, 18 December 2026:

- **Side by side.**
  - `is_current` keeps meaning the preferred boundary, the one the map and Stats read, so no read changes.
  - A redraw is a new approved version, and the WDPCA version stays stored as superseded.
  - `submit_boundary` takes a source.
  - A current line per source, for a later WDPCA import, goes to Deferred. Record 26 says so.
- **Forest reserves in newer national parks** are replaced by the park when an official source says the park absorbed them, such as the gazette notice or the park's General Management Plan. Without such a source they become additional designations of the park.
- **Forest reserves in GCAs, Open Areas and WMAs are both units.** The link is kept, and the overlap stays.
- **Selous.** Look for an official Selous boundary under a licence that allows publishing and redistribution. If none is found, use Selous minus Nyerere, both from WDPCA. That cut is an edit of WDPCA and stays under WDPCA's terms.

These follow from the above and are for the user to confirm with this file:

- **A forest reserve inside a game reserve** becomes an additional designation of the game reserve, at 75% or more as in task 04. Below that, both are units.
- **A game reserve inside a GCA or Open Area**, such as Mlele G.C.A.(S), and two of GCA, Open Area and WMA, are both units, as the forest reserves are.
- **Near duplicates.**
  - If an official source shows that one record took the place of the other, such as a GCA made a game reserve, the old one is replaced.
  - Otherwise the stricter designation stays the unit, and the other becomes its additional designation. The order runs from strictest: National Park, Game Reserve, Nature Forest Reserve, Forest Reserve, WMA, GCA, Open Area.
- **Redrawn pairs.** After the redraw is approved, a pair that no longer overlaps by half of the smaller area is retired, because the overlap is gone. The other pairs of the redrawn place are decided like any other.
- **A source, and no source.** Each decision cites a source in the decisions file: a URL, and the document's title and date. "Both are units" and the rules above need none. A source is used only to decide, so its licence matters only for a boundary.
- **The Selous source.** An official source is recorded as a `sources` row with its licence, in the migration. A WDPCA cut is stored with source `wdpca` and the release of the boundary it was cut from, with `derived_from_boundary_id` set.
- **Areas WDPCA lacks**, such as Ugalla River Game Reserve, are listed in the pull request with their source. Nothing is added.

## Do this

1. **The migration, `<timestamp>_boundary_source.sql`.**
   - `submit_boundary` gains `p_source_id text default 'sooty-earth-contributors'` and `p_source_release_id uuid default null`.
   - It refuses a source with no `licence_id`, unless it is `sooty-earth-contributors` or `wdpca`.
   - It refuses `wdpca` unless `derived_from_boundary_id` names a WDPCA boundary of the place, and then takes that boundary's release.
   - Drop the old signature, so there is one function.
   - If an official Selous source is found, insert its `sources` row and licence in the same migration.
2. **Record 26 and the design.**
   - In record 26, write how side by side is built: the superseded WDPCA version, and the source on every version. Say that a current line per source waits for a WDPCA import.
   - Add that line to the parcel's Deferred section.
   - In `docs/database/design.md` §4.2 and §6, give the new `submit_boundary` arguments.
3. **The decisions file and the script.**
   - `supabase/area_role_rules/tza.json` has the rules for forest reserves in game reserves, and `decisions`: one entry per link decided by hand, with `link`, `decision` (`replaced`, `additional_designation`, `keep`, or `redrawn`), the end it applies to, and `reason` and `source`.
   - `apply_area_rules.py` reads `decisions` before the rules. A link in `decisions` is not touched by a rule.
   - `replaced` calls `review_overlap(link, 'replaced', end)`.
   - `redrawn` makes no change in `apply`. It is checked after the redraw (step 6).
   - The CSV and JSON report gain the reason and source.
   - The decisions stay a pure function of the links, the rules and the file.
4. **Research and report.**
   - Search official sources for the parks and reserves above: the Tanzania Wildlife Management Authority (TAWA), Tanzania National Parks (TANAPA), the Tanzania Forest Service (TFS), gazette notices, and General Management Plans. The searches are for this:
     - which forest reserves the newer parks absorbed;
     - which near duplicate is the current record;
     - a Selous boundary and its licence;
     - areas WDPCA lacks.
   - Never use OpenStreetMap (record 26).
   - Run `report TZA` on hosted (read-only). Put the following in the pull request:
     - the counts by decision;
     - each replaced pair with its source;
     - the Selous source or the reason for the cut;
     - the areas WDPCA lacks.
   - Stop for the user to read the report and approve the hosted run.
5. **Tests.**
   - `test_apply_area_rules.py`: a decision overrides a rule, each decision kind, a missing reason refused, and the rule for a forest reserve in a game reserve at and below 75%.
   - The local database test: `apply` with a `replaced` decision withdraws the place, and undo restores it.
   - A boundary test on the local database: `submit_boundary` with a licensed source, with `wdpca` and a WDPCA boundary of the place, and refused without a licence or with `wdpca` without that boundary.
   - The existing overlap review, area role and boundary tests.
6. **Hosted, after approval.**
   - Apply the migration.
   - Run `apply TZA` as the admin.
   - Submit the new Selous boundary from the laptop, with its source, and approve it.
   - Run `check_boundaries.py measure --unchecked` and `load --unchecked`.
   - Measure Selous against Nyerere, and against the forest reserves of its `redrawn` pairs. Retire each `redrawn` link whose overlap is now below half of the smaller area.
   - Then check read-only:
     - Selous's area, and Nyerere's share inside it: slivers only, under 1%;
     - every additional designation has a confirmed link to a published unit;
     - no Tanzanian `overlaps` link is still `proposed`;
     - as `anon`, the default list's count has fallen by the new additional designations and the replaced places.
7. **Docs.**
   - In `supabase/README.md`, add the `decisions` list, and how to submit a boundary from a file with a source.

## Do not

- Do not use OpenStreetMap to choose, draw, or check any decision or boundary.
- Do not add places for areas that WDPCA lacks.
- Do not change the reads, `is_current`, or the meaning of `approve_boundary`. Do not add a per-source current line or an `is_preferred` column.
- Do not cut a boundary to remove an overlap between two units.
- Do not decide links of other countries. That is task 06.
- Do not rebuild tiles, change the app's screens, or change naturewatch-analysis.
- Do not apply the migration or run anything that writes to hosted before the user has read the report and approved it.

## Done when

- The migration, the decisions file and the script changes are merged, and the tests pass.
- The user has read the report, and the hosted run has been done after approval.
- All 51 Tanzanian pairs are decided or retired, and each replaced pair has a cited source.
- Selous has a new current boundary with its source, and Nyerere overlaps it by slivers only.
- The areas WDPCA lacks are listed for the user.
- The task is archived on this branch.

## How to work

- Check first whether UNEP-WCMC has answered. If they refused, stop and ask, because record 26 then moves to OpenStreetMap plus contributions.
- If an official source contradicts WDPCA on a pair in a way none of the decisions above covers, stop and ask.
- To undo, call `review_overlap(link, 'undo')` for the links in the applied CSV in reverse order. For Selous, submit the superseded WDPCA shape again, with source `wdpca` and derived from that boundary, and approve it.
