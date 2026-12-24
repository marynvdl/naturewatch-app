# Task 01 — Clean and match

Parcel: [Central African Units](../../parcels/central-african-units.md).

Repository: naturewatch-app. Branch `feat/task-01-clean-and-match` from `develop`, and open one pull request into `develop`. The parcel merged in #566.

## Goal

- A laptop script cleans the two boundary files without moving their boundaries in any meaningful way.
- It writes the cleaned shapes, a report of what changed in each unit, and a match file with each unit's decision, name, designation, IUCN category and legal status.
- It writes nothing to a database. The task stops for the user to check the shapes and the match file.

## Facts already stored

From the files and the hosted database (read-only), on 23 December 2026:

- **The files** are the user's `nordubangi.geojson` and `chinko.kml`. They are not committed: they are copied into the work directory.
- **Nord-Ubangi:** 6 polygons with 3D coordinates and the fields `Name` (with the decree in the text), `Short Name`, `Type` (`Parc National`, `Réserve de Faune`, `Domaine de Chasse`), `Area` and `Area Reported`.
- **Chinko:** 17 folders. Each feature's `Name` holds its kind, number, place, and an area in ha or km². Two quirks:
  - L'Aouk-Aoukale is a MultiGeometry with one polygon.
  - The folder `SDAT-2026_…` holds only the other folders.
- **The parcel keeps** these Chinko folders:
  - `PN_…` (5)
  - `RF_…` (2)
  - both `SDC_…` (7)
  - `ZCV_…`, `ZCV-Djema…`, `ZCV_PPP-WCS…` (58)
  - `DFC_…`, `DFC_Yalinga…`, `DFC_Nzako…`, `DFC_Denguiro…`, `DFC_PPP-WCS…` (69)
- **The parcel leaves out** `ZTB_…`, `PPP-WCS_ZTB_…`, `Couloir-pour-le-bétail` and `Zone-agricole`.
- **Drawing problems** (measured with GDAL, LAEA on 5°N 22°E):
  - 8 invalid rings: Zemongo PN, SDC-36, ZCV-49 Rafaï, DFC-Agoumar Moi, DFC-KeteMo, DFC-Rivière-Mbomou, DFC-Yalinga Bas-Kobou, DFC-Kitika.
  - 33 overlaps between kept neighbours over 0.5 km², the largest 19.6 km² (Manovo-Gounda / Aouk-Aoukale), none over 3% of the smaller unit.
  - 203 kept neighbour pairs less than 500 m apart that do not overlap.
- **The boundary QC thresholds** (Shaping Boundaries task 01, option A) flag parts under 0.01 km² and holes under 0.001 km².
- **The app `.venv`** has shapely 2.2.0 on GEOS 3.14.1, with `coverage_clean(gap_width, snapping_distance, merge_strategy)` and `coverage_is_valid`, and pyproj. It has no GDAL.
- **The hosted matches** and the user's decisions are in the parcel and in the table below. They came from overlaps with the current boundaries:

| Feature | Place | Decision |
|---|---|---|
| Parc-National-Chinko | Chinko `45905169-301a-4373-82ef-cd476ef5f6dc` | new boundary |
| Parc-National-Yata-Ngaya | Yata-Ngaya `51f2dd8d-cb53-4d07-ab7f-cf205ca9054d` | new boundary |
| Parc-National-Zemongo | Zemongo `25c06e1a-942e-4ce1-8927-4016ff7716a3` | new boundary |
| PPP-WCS_Parc-National-Bamingui-Bangoran-Awakaba | Bamingui-Bangoran `8b888cd4-6fb4-46f2-ba32-9c72d4b0957e` | new boundary |
| PPP-WCS_Réserve-de-Faune-de-Ouandja-Vakaga | Ouandjia-Vakaga `fe845292-82f4-45f7-a3ae-d5e9c0bad36d` | new boundary |
| PPP-WCS_Réserve-de-Faune-de-L'Aouk-Aoukale | Aouk-Aoukale `2ca2603c-9006-4adb-9325-5910082591ee` | new boundary |
| PPP-WCS_Parc-National-Manovo-Gounda | none; recognised by WHS `86162abc-e54f-4049-9ba2-9434aa050062` | new place |
| every other kept feature | none | new place |
| — | Abumonbazi `da1d4f4e-a25e-407e-8a6f-be22db0dcd75` | replaced by the six Nord-Ubangi units |
| — | André Félix `767ef008-da40-4ad6-acf2-ff5a8da420ef` | replaced by Yata-Ngaya |
| — | Avakaba Presidential Park `dc090eed-841b-4ee9-9923-ad5277ba0c09` | replaced by Bamingui-Bangoran-Awakaba |

## Proposed, for the user to confirm at the stop

- **Designations.** `designation` holds the English, as WDPCA stores it for CAR. `source_attributes.designation_fr` keeps the French, and `source_attributes.source_name` keeps the file's name. The user chose on 23 December 2026 to store the French as well. The IUCN categories come from the folder names.

  | Unit | `designation` | `designation_fr` | IUCN |
  |---|---|---|---|
  | PN | National Park | Parc national | II |
  | RF | Faunal Reserve | Réserve de faune | IV |
  | SDC | Hunting Sector | Secteur de chasse | VI |
  | ZCV | Community Hunting Zone | Zone cynégétique villageoise | VI |
  | DFC | Community Wildlife Area | Domaine faunique communautaire | VI |
  | Nord-Ubangi Parc National | National Park | Parc national | II |
  | Nord-Ubangi Réserve de Faune | Faunal Reserve | Réserve de faune | IV |
  | Nord-Ubangi Domaine de Chasse | Hunting Domain | Domaine de chasse | VI |

- **Names.** The prefix and the area suffix are dropped, and the hyphens and underscores are read as written:
  - "ZCV-60-Obo_Mbomou_74038ha" becomes "Obo – Mbomou (ZCV 60)".
  - "SDC-36_Chasse-au-trophée-36-Trois-Rivières_580123ha" becomes "Trois-Rivières (SDC 36)".
  - A park keeps its name without "Parc National", for example "Chinko".
  - Two units that would share a name keep their area, for example "Obo – Lili (ZCV 61, 56 km²)".
- **Legal status.** The user chose on 23 December 2026: a Chinko unit that has not been on the map before is *Proposed*, with the SDAT year 2026.
  - A matched place (Chinko, Yata-Ngaya, Zemongo, Bamingui-Bangoran, Ouandjia-Vakaga, Aouk-Aoukale) keeps its WDPCA status and year.
  - Manovo-Gounda has been on the map as a World Heritage Site and is *Designated*, with no year.
  - The Nord-Ubangi parks are *Proposed*.
  - The Nord-Ubangi faunal reserves and hunting domains are *Designated* in 2008 (décret 08/08).
- **The source** of each file. The user gave these on 23 December 2026, and confirmed the names and the match decisions:
  - `chinko.kml`:
    1. Decree no. 5 of the government of the Central African Republic: "ARRETE_05-MEFCP-DIRCAB-DGEFCP-DFAP-26_DFC-ZCV-SDC-ZTB_14-JAN-2026".
    2. The draft law "PORTANT-CREATION-DU-PARC-NATIONAL-CHINKO_2025-12-23_VF_2026".
    3. The proposed land-use plan of AP-RCA, "SDAT_Chinko_V2_2023-06-30".
  - `nordubangi.geojson`: a proposal by the local NGO SSD-NUF/ADD-FNU.

## Do this

1. **Script.** Add `supabase/clean_contributed.py`, in the pattern of `redraw_boundary.py`:
   - It has a docstring with its commands.
   - Its work directory is `CONTRIBUTED_WORK_DIR`, by default under the temp directory.
   - It has one command, `clean SET FILE`, where SET is `nordubangi` or `chinko`.
   - It runs on the app `.venv` with `python -I`.
2. **Read.**
   - GeoJSON is read with `json`. KML is read with `xml.etree`: Folder → Placemark → Polygon or MultiGeometry, the outer and inner rings, and the coordinates with Z dropped.
   - Each feature keeps its folder, its name, its description and a stable record id: `<file>#<folder index>.<placemark index>`.
   - The kept and left-out folders are named in the script, as the facts above list them.
3. **Repair.** In an equal-area projection (LAEA centred on the set's box):
   - Apply `make_valid(method="structure")`.
   - Drop parts under 0.01 km² and holes under 0.001 km².
   - Keep the polygonal result.
4. **Clean.** Once per set, over the kept and the left-out features together:
   - First, cut the kept units out of the left-out zones. A left-out zone only reserves gap space; it never takes land from a unit.
   - Follow the more carefully drawn edge, as the user chose on 23 December 2026 after seeing Manovo-Gounda's straight lines override Aouk-Aoukale's traced river (1.1 against 34 vertices per km). For each pair of neighbours, score each edge in vertices per km within 500 m of the other. An edge counts as clearly more careful when it has 1.5 times as many, and at least 2 more per km. Between such a pair, an overlap goes to the careful unit and a gap goes to the coarse one, so the border follows the careful edge. Other pairs go on to the longest-border rule.
   - `coverage_clean` with `gap_width=500`, GEOS's minimal snapping and `merge_strategy="longest_border"`. A trial snapping at 250 m and at 500 m collapsed narrow parts of units: a 1.8 km strip of the Likame hunting domain, and long stretches of the Mbomou river DFC. This step removes the overlaps and fills the gaps under 500 m that units enclose.
   - Close the open gaps under 500 m between two or more units, which `coverage_clean` leaves. These are found by a morphological closing of the union (mitred, 250 m out and in). A piece that touches only one unit is a notch in its own edge and stays. Each piece goes to the neighbour with the longest border along it.
   - Run `coverage_clean` once more, to make the shared edges exact, then drop the left-out zones.
   - Check that every shape is valid and that no units overlap. Report the length of the near-miss edges that remain at 500 m. These are edges of a unit near another unit with open land between them, such as an artefact arm along a neighbour on the outer edge.
5. **Report.** Write `report.tsv`, one row per kept feature, with:
   - the record id and name
   - the area before and after, in km², and the change in %
   - how far the edge moved: the width of the widest piece gained or lost, in metres
   - the parts and holes dropped
   - a flag when the change is over 1%, the edge moved more than 500 m, or more than 1 km of livestock corridor lies inside the unit's filled gaps

   Print the set's total change, and every flagged unit.
6. **Outputs**, in WGS84, 7 decimals:
   - `cleaned/<set>.geojson`
   - `changes/<set>.geojson`, the pieces added and removed, for checking in QGIS
   - `match/<set>.json`, each feature with: record id, decision, place id, designation, French designation, IUCN category, legal status, status year, proposed name, the source file's name, area and edge move, and for `replaced` rows the place and the units that replace it
7. **Tests.** Add `supabase/tests/test_clean_contributed.py` (unit tests, no database):
   - a bow-tie becomes valid with its area kept
   - a 300 m gap between two squares closes
   - an 800 m gap stays
   - a 5 km² overlap goes to one neighbour
   - a left-out feature between two units keeps its gap
   - the names from the facts above come out as proposed
   - a KML MultiGeometry is read
8. **Run** both sets, and report the totals, the flags and the paths of the outputs. Then stop for the user's check.
9. **After the user confirms**, put any change of name, designation or status into the script's tables and run again. The confirmed match files go in `supabase/contributed/<set>.json`, beside the `area_role_rules` files, for task 02 to read. The cleaned shapes stay in the work directory, which task 02 reads.

## Do not

- Do not write to the local or hosted database.
- Do not commit the input files or the cleaned GeoJSON.
- Do not snap to boundaries outside the two files (parcel Deferred).
- Do not simplify the boundaries beyond what the cleaning does.

## Done when

- Both sets are cleaned, every shape is valid, no units overlap, and the open gaps under 500 m between neighbours are closed.
- Each set's total area changes by less than 0.5%. Every flagged unit has been shown to the user.
- The user has confirmed the match files, names, designations, statuses and both sources, and the match files are committed.
- The tests pass.
- The task is ticked in the parcel and archived on this branch.

## How to work

- Read the inputs from a copy in the work directory. Run Python with `-I`.
