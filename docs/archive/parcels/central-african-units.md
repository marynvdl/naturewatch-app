# Parcel: Central African Units

Adds the management units of eastern Central African Republic and of Nord-Ubangi (DR Congo) from two boundary files the user supplied, and counts their stats.

*Defined on 23 December 2026, from the user's request. It uses the sweep deferred in [Stats Ledger](../../parcels/stats-ledger.md) and adds places that no source has, an open question of [Project Areas](../../parcels/project-areas.md).*

## Goal

The units of both files are places on the map and in the list, with clean boundaries, their own designations, and ledger stats.

## Sources

- `nordubangi.geojson`: six Nord-Ubangi units. Each of two blocks, Likame-Liango-Loba and Kambe-Eredika, has a proposed national park, a faunal reserve and a hunting domain. Together they replace WDPCA's single Abumonbazi.
- `chinko.kml`: the 2026 SDAT land-use plan for Mbomou, Haut-Mbomou, Haute-Kotto and Vakaga (law 20.026). These parts are kept: 5 national parks, 2 faunal reserves, 7 hunting sectors, 58 village hunting zones (ZCV) and 69 community wildlife areas (DFC), 141 in all, including the WCS areas in the north. The agricultural zones, the livestock corridors and the transhumance zones are left out.

The user may publish both. Their publisher and citation are recorded as `sources` rows with their licence (decision record 26) in task 02.

## Design

- **Cleaning without moving boundaries.** Repair invalid rings, then drop parts under 0.01 km² and holes under 0.001 km², the boundary QC thresholds. Then clean each file as one coverage in an equal-area projection: snap within 500 m, fill gaps narrower than 500 m, and give each overlap to the neighbour with the longest shared border. The left-out features stay in the coverage while it is cleaned, so a corridor or farm zone between two units is not filled in. A unit whose area changes more than 1%, or whose edge moves more than 500 m, is shown to the user.
- **Matching.** A new polygon that is the same unit as a WDPCA record becomes a new boundary version of that place (`submit_boundary` with the new source), and its changed designation or name is curated. The places: Chinko, Yata-Ngaya, Zemongo, Bamingui-Bangoran, Ouandjia-Vakaga, Aouk-Aoukale. Any other polygon becomes a new place, a management unit. Manovo-Gounda becomes a new place, recognised by its World Heritage Site.
- **Replaced records.** Abumonbazi is replaced by the six Nord-Ubangi units, André Félix by Yata-Ngaya National Park, and Avakaba Presidential Park by Bamingui-Bangoran-Awakaba National Park, as the user chose on 23 December 2026. Kotto Classified Forest stays a unit beside hunting sector 31.
- **Grouping.** Each unit keeps its own legal designation. "Nord Ubangi Forest" and "Chinko" are project areas, built in [Project Areas](../../parcels/project-areas.md), not additional designations.
- **Stats.** A sweep counts the current, eligible boundaries under the cap that the covers do not hold yet, with the same sprouts and method as the first ledger run, so the existing selections show them.

## Deferred

- Snapping the new units to WDPCA neighbours outside the two files, such as Bili-Uere and Bomu across the Mbomou.
- The project areas themselves.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop` in naturewatch-app, or into `main` in naturewatch-analysis. Task files are written when a task starts.

- [x] [Task 01 — Clean and match](../tasks/task-01-clean-and-match.md) — naturewatch-app
  - *Goal:* A laptop script cleans both files and writes the cleaned shapes, a report of each unit's change, and the match file with every unit's decision, name, designation, IUCN category and legal status. No database writes. Stops for the user to check the shapes and the match file.
- [x] [Task 02 — Load](../tasks/task-02-load.md) — naturewatch-app, hosted
  - *Goal:* The source rows in a migration, and a script that submits the new boundaries, adds the new places and records the replaced ones. Then boundary QC, overlap, recognition and ecoregion links for them. Local stack first, then hosted.
- [x] [Task 03 — Stats sweep and tiles](../tasks/task-03-stats-sweep-and-tiles.md) — naturewatch-analysis
  - *Goal:* The ledger sweep, priced from a pilot's measured reads and approved, then loaded. The protected-area tiles rebuilt so the map shows the new units.

## Done when

Every unit of both files is a published place with a cleaned current boundary that passed QC, the three replaced records are hidden, the units have ledger stats on their profiles, and the map draws them. The costs are in the step READMEs in naturewatch-analysis. The tests pass. No production deploy.
