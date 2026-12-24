# Task 02 — Load

Parcel: [Central African Units](../../parcels/central-african-units.md).

Repository: naturewatch-app, local stack then hosted. Branch `data/task-02-load` from `develop`, and one pull request into `develop`. Task 01 merged in #568.

## Goal

- Two `sources` rows with a new licence, in a migration.
- A laptop script that loads the confirmed match files of task 01: 141 + 6 units become places or new boundaries, and the three replaced records are hidden.
- Then boundary QC, overlap, recognition and ecoregion links for the loaded places.
- Local stack first, then hosted. The stats and tiles are task 03.

## Facts already stored

From the repo and the hosted database (read-only), on 24 December 2026:

- **The match files** are `supabase/contributed/chinko.json` (141 units, 2 replaced) and `nordubangi.json` (6 units, 1 replaced). Each unit has its record id, decision, place id, name, designation, French designation, IUCN category, `iso3`, legal status, status year and source name. The cleaned shapes are in `/Users/maryn/Projects/boundary-qc-work/contributed/cleaned/<set>.geojson`, keyed by record id.
- **Decisions:** 141 `new_place` (Manovo-Gounda among them, with `recognised_by` its WHS), 6 `new_boundary`, 3 `replaced`.
- **The six matched places** are WDPCA, published units, QC passed and eligible, with no curation. Their stored designation and IUCN category:

  | Place | WDPCA designation | IUCN | Match file |
  |---|---|---|---|
  | Chinko | Conservation Area | Not Reported | National Park |
  | Yata-Ngaya | Faunal Reserve | IV | National Park |
  | Zemongo | Faunal Reserve | IV | National Park |
  | Bamingui-Bangoran | National Park | II | National Park, named Bamingui-Bangoran-Awakaba |
  | Ouandjia-Vakaga | Faunal Reserve | IV | Faunal Reserve |
  | Aouk-Aoukale | Faunal Reserve | IV | Faunal Reserve |

  `curate_place` takes `display_name`, `designation`, `tagline`, `description` and `iso3`, not the IUCN category. As the parcel says, only a changed name or designation is curated. The IUCN category, legal status and year stay WDPCA's.
- **Their links:** each has confirmed `located_in` links recorded against its WDPCA boundary, and Aouk-Aoukale and Ouandjia-Vakaga a proposed `recognises`. None of the nine places has an `overlaps` link, so the replaced pairs have none yet.
- **New places** go in as the owner: `places` (`place_type_id` `conservation_area`, `publication_status` `published`, `area_role` `management_unit`), `conservation_area_details`, and a version 1 `place_boundaries` row, as `import_wdpa.py` and `import_ecoregions.py` do. No RPC creates a place. `listed_places` needs `realm` `Terrestrial`. A new boundary starts `qc_status` `unchecked` and `stats_eligibility` `pending`.
- **`submit_boundary`** (`20261220100000_boundary_source.sql`) needs a current boundary and refuses a source without a licence. `approve_boundary` makes it current. `redraw_boundary.py` `submit` has the pattern and `as_admin`.
- **`review_overlap(link, 'replaced', hide)`** needs a proposed `overlaps` link between two conservation areas, with the kept end a published management unit. It withdraws the hidden end with the reason "Replaced by <name>" and excludes its boundary from Stats. Only one link can hide a place.
- **The link scripts** `derive_overlaps.py` and `derive_recognises.py` compute from the WDPCA build file, which lacks the new shapes. `derive_ecoregion_links.py` reads current boundaries from the database. Their loads skip a pair that already has an active row. They have `polygonal()`, `shared_area()` and the 1° grid cut, in EPSG:6933.
- **Confirmation shares in use:** `recognises` at 75% of the park (`object_coverage`), `located_in` at 10% of the park (`subject_coverage`). Hosted `overlaps` were loaded as proposed at a larger share of 50%.
- **QC** for new boundaries is `check_boundaries.py measure --unchecked` then `load --unchecked`, which also sets the first eligibility.
- **Latest migration** is `20261223120000_dominant_pressure.sql`.

## Decided by the user

On 24 December 2026:

- **Licence.** A new licence row, `published-with-permission`: attribution required, redistribution allowed, no public text. Both sources carry it.
- **Abumonbazi.** `replaced` goes on its overlap link with the Nord-Ubangi unit that shares the most area, so the reason names that unit. The other five overlap links are confirmed with `keep`.

## Do this

1. **Migration** `20261224100000_contributed_sources.sql`:
   - The licence `published-with-permission` ("Published with permission", no URL, `requires_attribution` true, `share_alike` false, `allows_commercial` false, `allows_reuse` true).
   - Source `car-sdat-2026`, kind `publication`: publisher the Ministry of Water, Forests, Hunting and Fishing of the Central African Republic. Its citation names the three documents of task 01: decree no. 5 (`ARRETE_05-MEFCP-DIRCAB-DGEFCP-DFAP-26_DFC-ZCV-SDC-ZTB_14-JAN-2026`), the draft law creating Chinko National Park (`PORTANT-CREATION-DU-PARC-NATIONAL-CHINKO_2025-12-23_VF_2026`), and the SDAT of AP-RCA (`SDAT_Chinko_V2_2023-06-30`). Published 2026.
   - Source `ssd-nuf-nord-ubangi`, kind `dataset`: publisher SSD-NUF/ADD-FNU, a proposal for the Nord-Ubangi units.
2. **Script** `supabase/load_contributed.py`, in the pattern of `redraw_boundary.py`, run with `python -I` on the app `.venv`. Its work directory is `CONTRIBUTED_WORK_DIR`, as in `clean_contributed.py`. A table in the script maps each set to its source. Commands:
   - `load SET`, as the admin `ADMIN_USER_ID`, in one transaction:
     - `new_place`: insert the place, its details (`protection_kind` `protected_area`, `designation_type` `national`, `realm` `Terrestrial`, the match file's designation, IUCN, `iso3`, status and year, the set's source, `source_record_id` the record id, `source_attributes` with `designation_fr` and `source_name`) and its version 1 boundary (approved, current, the set's source and record id).
     - `new_boundary`: `submit_boundary` with the set's source, then `approve_boundary`. The record id goes in `source_record_id`. Curate the designation where it differs from WDPCA's, and the name where the match file gives one.
     - A record id that already has a boundary from the set's source is skipped, so a second run changes nothing.
     - Prints the counts per decision.
   - `links SET`, read-only: for the set's loaded places, compute on this machine, against the current boundaries in the set's box with a 0.5° margin:
     - `overlaps` with published conservation areas outside the set, at 1% of either place.
     - `recognises` from published recognitions.
     - `located_in` to published ecoregions.

     The coverages are those of the existing scripts, reusing their functions. Writes `links_<set>.tsv`.
   - `load-links SET`, in one transaction:
     - Retire the active derived links of the six re-bounded places whose boundary ids are no longer current.
     - Insert the TSV rows as derived, proposed links. `overlaps` go in at a larger share of 50%, as on hosted, and the replaced pairs at any share.
     - Confirm only these rows, at the shares in use: `recognises` at 75%, `located_in` at 10%.
   - `replace SET`, as the admin: for each `replaced` row, `review_overlap(link, 'replaced', place)` on its link with the unit in `replaced_by`. Where there are several, use the unit that shares the most area, and give the other links `keep`.
3. **Tests.** `supabase/tests/test_load_contributed_local.py` on the local stack in a rolled-back transaction, like `test_redraw_boundary_local.py`. Use a tiny set: one new place, one new boundary on a fixture WDPCA place, one place replaced by two units, a recognition and an ecoregion. Check:
   - the places, details, boundaries and curations
   - a second `load` changes nothing
   - the links and their statuses
   - the stale link retired
   - the replaced place withdrawn, with the reason naming the larger unit, and the other link confirmed
   - an unlicensed source refused
4. **Local run.** Apply the migration locally. Copy the nine hosted places of the parcel and the Manovo-Gounda WHS (place, details, current boundary) read-only into the local stack, with the ecoregions of the box. Run `load`, `links`, `load-links` and `replace` for both sets, then `check_boundaries.py measure --unchecked` and `load --unchecked`. Report the counts. Then delete the copied rows.
5. **Hosted run**, after a dry run of `supabase db push --linked`: push the migration, then run the same commands for both sets, and QC. Report:
   - places, boundaries and links added, and the links confirmed
   - QC results and eligibility, with any unit flagged or over the cap
   - the three hidden places
   - the list count before and after
6. **Docs.**
   - `docs/database/design.md`: the new licence and sources, and contributed places added as the owner.
   - `docs/user/data.md`, Places: a sentence on the units from the two contributed sources.

## Do not

- Do not change the IUCN category, status or year of a matched place.
- Do not run the stats or rebuild tiles (task 03).
- Do not snap to boundaries outside the files, or edit the cleaned shapes.
- Do not commit the cleaned GeoJSON or the link TSVs.

## Done when

- The migration is applied on hosted, and both sources carry the licence.
- Hosted has 147 contributed units: 141 new places with version 1 boundaries, 6 matched places with a new current boundary and their curations.
- Every new boundary has QC findings, and each flagged one has been shown to the user.
- Their links are loaded and confirmed at the shares in use. The six matched places have no active derived link on an old boundary.
- Abumonbazi, André Félix and Avakaba are withdrawn as replaced.
- The tests pass, and the docs say what the task names.
- The task is ticked in the parcel and archived on this branch.

## How to work

- Run Python with `-I`. Hosted writes use `SUPABASE_ACCESS_TOKEN` and `ADMIN_USER_ID`, as in the earlier scripts.
- Hosted runs are free database work: no Batch or Earth Engine.
