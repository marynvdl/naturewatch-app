# Task 06 — Other countries

Parcel: [Management Units](../../parcels/management-units.md).

Repository: naturewatch-app. Start from `develop`. Task 05 merged in #541.

## Goal

- Rules files cover the most common designation pairs of the 32 countries with 20 or more proposed `overlaps` links.
- The rules run in six regional batches. The user reads each batch's report and approves its hosted run.
- Large, loosely protected areas are decided per designation, as the table below says.
- Pairs that no rule covers stay in the review queue.
- The overlaps are computed again, and a report says what overlap remains between management units, including the pairs under half of the smaller area that were never loaded.

## Facts already stored

From the code and the hosted database, on 19 December 2026:

- **What waits.** 4,003 proposed `overlaps` links between published conservation areas, in 103 countries. 32 countries have 20 or more each, 3,657 links in all:

  | Batch | Countries, with links |
  | --- | --- |
  | Africa | Morocco 86, South Africa 69, Zambia 58, Nigeria 33, Ethiopia 28 |
  | Oceania | Australia 158, New Zealand 58 |
  | Western Europe | Germany 84, Netherlands 77, Austria 55, France 53, Spain 33, United Kingdom 26, Italy 23 |
  | Eastern Europe | Estonia 115, Greece 111, Russia 76, Slovenia 56, Ukraine 36, Poland 30, Bulgaria 29, Romania 27, Slovakia 20 |
  | Americas | USA 675, Brazil 257, Venezuela 97, Canada 43, Mexico 31 |
  | Asia | India 704, Japan 419, South Korea 65, Sri Lanka 25 |

  The other 71 countries hold 346 links. Tanzania has none left. The 26 UK links are the ones task 04 left: 15 below 75%, and 11 that no rule covered.
- **The common kinds**, with the inner area first:
  - **A zone or overlay inside a unit.** Zones of Estonian nature reserves and parks (115), Greek nature reserve and core zones in National Parks, Wilderness, Wilderness Zone and Reference Areas in Australian National Parks, US Wilderness Areas in National Parks, Wildlife Refuges, National Monuments and National Conservation Areas, Japanese Wildlife Protection Areas in National and Quasi National Parks (148), Italian State Nature Reserves in National Parks, Slovak National Nature Reserves in National Parks.
  - **A reserve inside a large, loosely protected area.** Indian Reserve Forests in an Eco Sensitive Area (476), German Nature Reserves in Landscape Protection Areas (71), Brazilian units in Environmental Protection Areas (157), Moroccan sites in Permanent Hunting Reserves (65), Zambian Forest Reserves in Game Management Areas (55), French reserves in Regional Nature Parks (40).
  - **The same designation twice**, nested or nearly the same: Indian forests, US Wildlife Refuges, South African Nature Reserves, Brazilian Indigenous Areas, Russian zakazniks.
- **India's Eco Sensitive Areas.** 8 are published, 68,365 km² in all. The Western Ghats one is 60,268 km² and has 470 proposed links.
- **`apply_area_rules.py`** (tasks 04 and 05). For one country it reports, then applies through `review_overlap` in one transaction as the admin. A rule adds the inner end when its share inside the outer one is at least `min_share`. When both ends pass, the smaller one is added. Rules run in order, and an area that holds additional designations is not added to another. `decisions` and `exceptions` are per link.
- **`derive_overlaps.py compute`** pairs every published conservation area from the importer's filtered file, at 1% of either place or more. On 28 November 2026 it took 13.8 minutes and 2 GB, and found 458,877 pairs. Only pairs at 50% or more of the smaller place were loaded. The filtered file is no longer on this laptop. `import_wdpa.py build` writes it again from the pinned zip, and needs about 8 GB.
- **Selous** has a redrawn current boundary (task 05), which the filtered file does not hold.

## Decided

With the user, 19 December 2026:

- **Scope.** Rules for the 32 countries above. The other 71 countries' links stay in the review queue, and the final report counts them.
- **Batches.** Six regional batches, in the order of the table. Each batch has one combined report and one approval. Each country keeps its own rules file.
- **India's Eco Sensitive Areas become additional designations.** The forests and protected areas inside them stay units, and each Eco Sensitive Area hangs from them. This needs a new kind of rule, where the outer area is added.
- **Large, loosely protected areas are decided per designation**, as proposed in the table below.

These follow from the above and are for the user to confirm with this file:

- **Zones and overlays inside a unit are added**, at 75% or more inside, as in task 04. This covers the zones of a park or reserve, Wilderness and research areas inside an agency's land, and hunting bans and protected forests inside a park.
- **Large, loosely protected areas.** Each falls into one of three kinds:

  | Kind | What happens | Designations |
  | --- | --- | --- |
  | A managed landscape: a park with its own body and plan | It is the unit. The reserves inside it are added, like a UK AONB | Regional Nature Park (FRA), Nature Park (AUT, BGR), Natural Park (ESP, MAR, ROU, RUS), Landscape Park (POL, SVN), Regional landscape park (UKR), Protected landscape (nature park) (EST), Quasi National Park and Prefectural Natural Park (JPN), Conservation Park (NZL) |
  | A zoning or rule over land, with no body managing it | It is added, and hangs from the units inside it, like an Eco Sensitive Area | Eco Sensitive Area, Eco-Sensitive Zone, and the combined record "Protected Forest, Reserve Forest, Unclassed Forest and Revenue" (IND), Landscape Protection Area (DEU, AUT), Protected Landscape Area (POL), Permanent Hunting Reserve (MAR), Mountain Catchment Area (ZAF), Protective Zone, National Hydraulic Reserve, Rural Integrated Development Area and Critical Area with Treatment Priority (VEN), Baekdudaegan Mountains Reserve and Special measure areas (KOR), Green Corridor (JPN), Protection Plan (ESP) |
  | A real unit with its own managers, beside another unit | Both are units. The link is kept, and the overlap stays | Game Management Area (ZMB), Controlled Hunting Area (ETH), Environmental Protection Area and Indigenous Area (BRA), Indigenous Protected Area (AUS), Protected Environment (ZAF) |

- **An added outer area hangs from every unit inside it**, when that unit lies at least 75% inside it. Each such link is confirmed as `additional_designation` on the outer area. Its other links stay proposed.
- **The same designation twice.** The inner one is added at 75% or more, and the smaller one when both pass, as in task 04.
- **US Marine Protected Areas** that share their ground with a Wildlife Refuge, National Park or other agency unit are added, whichever end is larger.
- **The United Kingdom** joins the Western Europe batch: National Scenic Areas inside a National Park are added, and its other uncovered pairs stay in the queue.
- **A link with ends in two countries** is left in the review queue (two links today).
- **No replacements or redraws.** This task only sets roles and keeps links. A pair that looks out of date is left in the queue and listed in the report.

## Do this

1. **The outer rule, in `apply_area_rules.py`.**
   - A rule may say `"added": "outer"`. Then the unit is the inner end, its share inside the outer end must be at least `min_share`, and the outer end is added.
   - The outer end may be added from several of its units. Each link is its own row, and the first one sets the role.
   - The other rules stay as they are. The decisions stay a pure function of the links, the rules and the file.
2. **Batches.** `report` and `apply` take several ISO3 codes, or a batch name from `supabase/area_role_rules/batches.json`.
   - `report` writes one CSV and JSON per country, and `area_rules_<batch>.json` with the counts of the whole batch.
   - `apply` checks every country's report, then applies the whole batch in one transaction. Any error rolls back the batch. It writes one applied CSV per country.
   - A link whose ends lie in two countries is skipped, and counted.
3. **The rules files**, one per country, in `supabase/area_role_rules/`. Before writing each, read the WDPCA designations of the country's links. The table above settles the loosely protected areas. For the rest, write rules only for the kinds above. Keep a designation's spellings together, as in `gbr.json`.
4. **For each batch, in the order of the table:**
   - Run `report` on hosted (read-only).
   - Put in the pull request: the counts by country and by rule, the new additional designations, five rows checked by hand, the pairs left uncovered by designation pair, and any pair that looks out of date.
   - Stop for the user to read the report and approve that batch's hosted run.
   - After approval, run `apply` as the admin. Check read-only that every additional designation has a confirmed link to a published unit, and the default list's count as `anon`.
   - Then go on to the next batch.
5. **What remains.**
   - Run `import_wdpa.py build` and `derive_overlaps.py compute` on this laptop.
   - Add `derive_overlaps.py remaining`. It is read-only. It reads the links file and the live places, and counts the pairs between two published management units by country, and by share of the smaller area: 1–25%, 25–50%, 50–75%, 75–90%, and 90% or more. For each band it says how many are stored as kept, how many are still proposed, and how many were never loaded. A pair whose current boundary is not the one in the file, as with Selous, is listed apart with its stored figures.
   - It writes `remaining.csv` and `remaining.json` in the work directory.
   - Put the counts in the pull request and the archived task file, for the user to accept.
   - Then delete the filtered file and the shapes file.
6. **Tests.**
   - `test_apply_area_rules.py`, with no network: the outer rule at and below 75%, an outer area added from several units, an outer area whose unit is already added, a batch over two countries, and a link across two countries skipped.
   - The local database test: `apply` of a batch of two countries, and a refused batch when one country's report no longer matches.
   - A test of `remaining` on a small links file and fixtures: the bands, kept, proposed and never loaded, and a pair with a boundary that changed.
   - The existing area role, overlap review and rules tests.
7. **Docs.**
   - `supabase/README.md`: the outer rule, batches, and `remaining`.
   - In the parcel, under Deferred, the count of links in the 71 countries without rules.

## Do not

- Do not hide, replace or redraw any place, or add a `decisions` entry other than to correct a rule's mistake.
- Do not cut a boundary to remove an overlap between two units.
- Do not add a migration, a relationship type, or a new admin function. The script uses `review_overlap`.
- Do not load the new pairs under 50% as links. They are counted only.
- Do not change the app's screens, rebuild tiles, or change naturewatch-analysis. Task 07 rebuilds the tiles.
- Do not run `apply` on hosted for a batch before the user has read its report and approved it.
- Do not use OpenStreetMap.

## Done when

- The outer rule, batches, the rules files and `remaining` are merged, and the tests pass.
- Each of the six batches was reported, approved and applied on hosted.
- Every additional designation has a confirmed link to a published unit, and the pairs no rule covers are still proposed.
- The `remaining` counts are in the pull request and in the archived task file, and the user has accepted them.
- The task is archived on this branch.

## How to work

- Check first whether UNEP-WCMC has answered. This task changes roles and links only, so it goes on unless they refused. If they refused, stop and ask.
- If a batch's report shows a rule doing something wrong in more than a handful of pairs, stop and ask before adding exceptions.
- If a designation in a country's links is a large, loosely protected area that the table above does not name, stop and ask which kind it is.
- To undo a batch, call `review_overlap(link, 'undo')` for the links in its applied CSVs, in reverse order, as the admin.

## Result

Applied on hosted on 19 December 2026. After each batch, every additional designation had a confirmed link to a published unit.

| Batch | Made additional | Kept as two units | Default list after |
| --- | --- | --- | --- |
| Before the task | | | 39,251 |
| Africa | 148 | 87 | 39,111 |
| Oceania | 154 | 53 | 38,960 |
| Western Europe | 265 | 17 | 38,751 |
| Eastern Europe | 378 | 40 | 38,379 |
| Americas | 679 | 247 | 37,736 |
| Asia | 950 | 70 | 37,320 |

`derive_overlaps.py remaining` found 3,392 pairs of management units that still overlap, by share of the smaller area:

| Share | Kept | Proposed | Never loaded |
| --- | --- | --- | --- |
| 90–100% | 244 | 337 | |
| 75–90% | 51 | 59 | |
| 50–75% | 73 | 361 | |
| 25–50% | | | 480 |
| 1–25% | | | 1,787 |

Counted apart: 450,775 pairs among the 950 Indian forests that share one placeholder shape, and six pairs with the redrawn Selous. The user accepted these counts.
