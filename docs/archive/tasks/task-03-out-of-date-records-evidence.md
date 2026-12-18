# Task 03 — Evidence for out-of-date records

Parcel: [Management Units](../../parcels/management-units.md).

Repository: naturewatch-app. Start from `develop`. Task 02 merged in #533.

## Goal

- Store WDPCA `STATUS` and `STATUS_YR` for conservation areas.
- A read-only script finds the overlapping WDPCA records in Tanzania and the United Kingdom that look out of date, from WDPCA alone. Task 05 decides them.
- A separate count measures how far OpenStreetMap covers the same countries. It only helps judge a switch, should UNEP-WCMC refuse permission.
- Decision record 26 records the source rules: WDPCA plus contributed boundaries, with each one's source and licence, and OpenStreetMap as the fallback.

## Facts already stored

From the code, the hosted database and the local WDPCA file, on 17 and 18 December 2026:

- **The columns.** `conservation_area_details.legal_status` (text) and `status_year` (integer, null) exist (`20261112100000_types_and_details.sql`), with no CHECK. All 39,521 hosted rows have both empty. `recognition_details` has neither column. `docs/database/design.md` says `inscribed_on` comes with `STATUS_YR`.
- **The values.** In the October 2026 file, terrestrial polygons with `GIS_AREA` of 10 or more have `STATUS` `Designated` 48,920, `Proposed` 965, `Established` 441, and `Inscribed` 207. That count includes recognitions. 5,124 have `STATUS_YR` 0, and the rest run from 1800 to 2026. The file also has `REP_AREA`, the area the country reported, which is not stored.
- **Selous and Nyerere, in WDPCA alone.**
  - Selous G.R. is a Game Reserve, `Designated` in 1905, at 41,309 km².
  - Nyerere National Park lies 76% inside it.
  - Ugalla River National Park was `Designated` in 2019, and Ugalla G.R. (N) in 1965.
- **The importer.** `import_wdpa.py attributes` sets `designation_type` and `criteria` on stored places from the filtered file, in batches of 5,000. A merged place takes the values of its lowest SITE_PID. A file built with other columns is built again, which downloads the pinned 2 GB zip. Since task 09 `upload` also writes `designation_type`.
- **The overlaps.** 4,302 `overlaps` links wait as `proposed`. Counted by the subject's first country, Tanzania has 51 and the United Kingdom 267. Tanzania has 437 published conservation areas and the United Kingdom 468.
- **OpenStreetMap through Overture.** Release `2026-10-21.0`, `base/land_use`, is free to read from the public bucket. naturewatch-analysis reads it with DuckDB for Mines and Dams. In a box around Tanzania and its neighbours, a read took 81 seconds and found 309 protected areas and parks of 10 km² or more, all valid.
- **The licences.**
  - The [WDPCA terms](https://www.protectedplanet.net/en/legal) allow non-commercial publishing with attribution, the release month, and a link to Protected Planet, if the data cannot be downloaded. They forbid sub-licensing and redistribution without UNEP-WCMC's written permission. The protected-area tiles are a public file, `nature-watch-tiles/places/protected-areas/v1/places.pmtiles`.
  - The OSMF guidelines ([Horizontal Map Layers](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Horizontal_Map_Layers_-_Guideline), [Collective Database](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Collective_Database_Guideline_Guideline)) apply share-alike when OpenStreetMap and other data are mixed for one feature type. They also apply it when other data is added "based on comparison with OpenStreetMap".
- **Boundaries today** (decision records 5 and 6). `place_boundaries` holds versions in a line: one current, approved boundary per place, and approving a new one supersedes it. Every row has `source_id`, `source_release_id`, `source_record_id` and `source_url`. A repair or edit is a new row with `derived_from_boundary_id`. Each `sources` row can name a licence.

## Decided

With the user, 18 December 2026:

- **WDPCA plus contributions.**
  - WDPCA stays the base.
  - Boundaries are improved from government and other online sources, and uploads, never from OpenStreetMap.
  - A source is used only if its licence allows publishing and redistribution, and that licence is recorded.
- **The fallback.**
  - The user asked UNEP-WCMC by email on 18 December 2026 whether the WDPCA can be shown as vector tiles from a public bucket, and whether a corrected boundary from an official source may be shown. If they agree, nothing changes.
  - If they refuse, Nature Watch moves to OpenStreetMap plus contributions.
  - Nothing here assumes either answer.
- **Stale records are found from WDPCA alone.** OpenStreetMap is not used to choose which record to fix, so no fix can count as made by comparison with it.
- **OpenStreetMap is only counted, by country and designation.** The counts estimate what the fallback would cost. They list no record to fix.
- **Contributions stay portable.** Each contributed boundary records whether it was drawn from scratch, taken from an official source, or edited from WDPCA. Its terms allow it to move under ODbL. Record 26 says so. The terms and the columns are built when a task first needs them.
- **Countries.** Tanzania and the United Kingdom. The script takes any country code, for task 06.

These follow from the above and are for the user to confirm with this file:

- `STATUS` is stored as WDPCA writes it, in `legal_status`. `STATUS_YR` 0 becomes null.
- Conservation areas only. Recognitions get no new column, and `inscribed_on` stays deferred.
- Nothing on screen shows the two fields yet.

## Do this

1. **Status, `import_wdpa.py`.**
   - Add `STATUS`, `STATUS_YR` and `REP_AREA` to the filtered file's columns, so a file built before is built again.
   - `attributes` also sets `legal_status` and `status_year` on `conservation_area_details`, and `upload` writes them too. A merged place takes its lowest SITE_PID's values. `REP_AREA` stays in the file for the report and is not stored.
   - Report the rows changed, the count by status, and how many years are empty.
2. **The report, `supabase/find_stale_records.py report ISO3`.**
   - It reads the database as the owner, with the importer's connection, and the filtered file. It writes nothing to the database.
   - For each `overlaps` link in the country, in any status, it gives both places' designation, status, year, mapped area, reported area, and the share each covers of the other.
   - It flags each pair with one or more signals:
     - **newer inside older:** the later-designated area lies mostly inside an older, larger one, as Nyerere does in Selous;
     - **mapped far from reported:** the mapped area differs a lot from `REP_AREA`;
     - **proposed:** either area is only `Proposed`;
     - **near duplicate:** 90% or more of both, as the parcel counts them.

     Propose the thresholds from the counts.
   - For each newer-inside-older pair, it gives the area of the older one with the newer one cut out. All from WDPCA.
   - It writes `stale_<iso3>.csv`, one row per pair, and `stale_<iso3>.json`, with the counts by signal and the thresholds, to `STALE_WORK_DIR`.
3. **The OpenStreetMap count, `supabase/find_stale_records.py osm-coverage ISO3`.**
   - It reads Overture `base/land_use` release `2026-10-21.0` within the country's outline, in subtype `protected` or with a `protect_class` tag, at 10 km² or more.
   - It writes only totals to `osm_coverage_<iso3>.json`, for each WDPCA designation:
     - how many places OpenStreetMap covers by half or more, and how many it misses;
     - how many OpenStreetMap areas no place covers;
     - and how many OpenStreetMap areas carry a `protection_title` or `protect_class`.

     No list of records is written.
   - Add `duckdb` to `supabase/requirements.txt`.
4. **Run both** for `TZA` and `GBR`, reading the hosted database. They are read-only, so no approval is needed. Report in the pull request:
   - the pairs by signal;
   - Selous and Nyerere, and Selous with Nyerere cut out;
   - the Tanzanian pairs no signal explains;
   - the OpenStreetMap coverage per country.

   Check 10 flagged pairs by hand.
5. **Decision record 26, "Boundary sources: WDPCA and contributions", in `docs/database/decisions.md`.** It records the decision above, and these points:
   - **Kinds of source:** WDPCA, official sources and uploads. Each source's licence is recorded, and only licences that allow publishing and redistribution are used.
   - **Kinds of contribution:** drawn from scratch, taken from an official source, or edited from WDPCA. Their terms would allow ODbL, so they could move if the fallback happens. An edit of WDPCA stays under WDPCA's terms.
   - **The fallback:** OpenStreetMap plus contributions, if UNEP-WCMC refuses. Why OpenStreetMap is not mixed in: share-alike on mixing, references, and comparison, under the OSMF guidelines.
   - **What changes from record 5:**
     - boundaries from several sources can sit side by side, and one is preferred for analysis and the map;
     - a published output names the sources it holds.

     The columns and functions are left to task 05.
   - **The alternatives:** a master boundary merged with OpenStreetMap, OpenStreetMap for whole countries, and OpenStreetMap only.
6. **The parcel.**
   - Replace the licence open question with the decision. Note the UNEP-WCMC request as pending.
   - Rewrite the Design bullet on WDPCA and OpenStreetMap to point at record 26.
   - Task 05: its redraws come from WDPCA, official sources or uploads, and it builds the side-by-side boundaries of record 26.
   - The open question on areas only OpenStreetMap has: such an area can be added only from another source.
   - Deferred: the contributor terms.
7. **Tests.**
   - `test_import_wdpa.py`: the new columns, year 0 as null, and an unknown status kept as written.
   - A new `test_find_stale_records.py` on fixtures, with no network: each signal, the cut-out area, and the coverage totals.
   - The existing pytest folders for `supabase/`, run separately.
8. **Hosted.** Build the filtered file again, then run `attributes` against hosted from the laptop with `SUPABASE_ACCESS_TOKEN`, only after the user approves. Then check read-only:
   - the counts by status and the empty years match the file;
   - the default list's first 50 ids and count are unchanged as `anon`.
9. **Docs.** In `supabase/README.md`, the status columns under `attributes`, and how to run the report and the count. In `docs/database/design.md`, the source of `legal_status` and `status_year`.

## Do not

- Do not use OpenStreetMap to choose, draw or check any record to fix. Do not write a per-record list of OpenStreetMap matches.
- Do not store any OpenStreetMap data in the database, or put it in tiles.
- Do not build the side-by-side boundaries yet, or change `place_boundaries`.
- Do not decide any link, set any role, or redraw any boundary.
- Do not add `inscribed_on` or show the status on screen.
- Do not contact UNEP-WCMC. The user does.
- Do not change naturewatch-analysis.

## Done when

- Hosted conservation areas have `legal_status` and `status_year` from the October 2026 file. The default list is unchanged.
- The report and the OpenStreetMap count are run for Tanzania and the United Kingdom, and their findings are in the pull request.
- Decision record 26 and the parcel changes are written. The user has read them.
- The tests pass, and the task is archived on this branch.

## How to work

- The report reads the hosted database only to fetch shapes. If a read is slow, take the shapes from the importer's filtered file, as `derive_recognises.py compute` does.
- If a signal needs a threshold the user should choose, stop at step 4 and show the counts at a few values.
