# Task 03b — Dam record fixes

Parcel: [Dam Years](../../parcels/dam-years.md).

Repositories: both. naturewatch-analysis corrects the records, reloads the hosted table and rebuilds the tiles. naturewatch-app reads the new archive and stops the flicker between years. Start after app #525 is merged.

## Goal

A dam's card shows its own details, not those of a neighbour. Impossible and empty values are gone. The values the user checked by hand are in. Moving the timeline no longer makes a layer blink.

## Facts already stored

Measured on 16 December 2026 from the full merge, against Global Dam Watch (GDW).

- **Register matches by position.** `nearest_register` in `dams/records.py` gives a register dam to the nearest shape within 1 km, and the reservoir outline counts as a shape. A pond beside a big reservoir can then beat the real dam.
  - Garrison Dam has a pond's year, height and use. Chief Joseph's reservoir, Rufus Woods Lake, has Grand Coulee's.
  - Of 4,246 GDW dams dated by the US register, 159 years differ by more than 10 years, 114 heights by more than 3 times, 91 capacities are under a tenth and 78 over ten times.
  - Norway: 12 of 166 capacities are under a tenth.
- **South Africa by name.** 17 of 328 capacities are under a tenth, where the register lists a side wall under the same name (Voëlvlei). The years are sound: the register is usually earlier where GDW holds a later raising.
- **Wikidata by name.** 6,849 items went to more than one dam. Some are parts of one dam (Cardiff Bay Barrage, 13).
- **Values.** Heights of 796, 770 (two, in feet) and 333 m, 10 heights of 0, and a capacity of 342,341 million m³ at Soo Locks. 1,043 names are only a generic word. 259 owners or operators are "Unknown". `tidy()` writes "Doi Blm" and "Us Fish And Wildlife Service". One US link has no dam id and five links contain spaces.
- **Names.** GDW's name comes first, so Gariep Dam is titled "Hendrik Verwoerd".
- **The largest dams.** Of the 1,000 largest by GDW capacity, 951 have a year, 11 a "before" year and 38 neither. 27 of those 49 have a name. New dams that GDW lacks, such as Julius Nyerere, have no capacity and are not in this count.
- **Inputs.** The block records and matches are in `seeds/dams/records/2026-10/v1/blocks/` and on the laptop. They hold each match's distance but not which shape it was to. The block shapes were deleted with the scratch.
- **Flicker.** `MapComponent.vue` names a layer's map source and layers after the year (`Dams2025`). A new year adds a new source and removes the old layers at once, so the map is empty until the same tiles are read again. Mines and Oil and gas do the same. Only the filter needs to change.

## Values from the user

| Dam | Stored now | Value | Checked |
| --- | --- | --- | --- |
| Julius Nyerere, `osm:r9998429` | not dated, full | 2022 | Reservoir filling began in December 2022, all turbines ran by April 2025, inaugurated 22 August 2026 |
| Mobayi-Mbongo, `gdw:27844` | not dated, full | 1989, partial | 1989 confirmed (actualite.cd). Partial is from the user; no source found |
| Barrage Inga I, `gdw:25453` | not dated, offstream | 1972 | confirmed (Wikipedia, Inga dams) |
| Barrage Inga II, `gdw:30308` | 1977 | 1982 | found while checking Inga I; Store norske leksikon gives 1976–1982 |

The user chose 2022 for Julius Nyerere on 16 December 2026. The timeline ends in 2025 and hides later dams, and 2022 is when the river was dammed.

## Do this

### naturewatch-analysis

1. **Register matching.** Give a register dam to a dam by shared name and distance first, then by distance to the wall or GDW point, and to a reservoir outline last. Where GDW or the reservoir's area gives a size, refuse a match that clearly disagrees. A refused match adds no year and no detail.
2. **South Africa.** Where several register rows share a name, use the one whose capacity agrees with GDW, else the largest.
3. **Wikidata.** Keep an item on its nearest dam, and on others only when they touch or share its reservoir. Parts may share the year and article, not the height or capacity.
4. **Values.** Drop heights of 0 or over 320 m unless GDW agrees, capacities the reservoir cannot hold, generic names, "Unknown" owners and broken links. Keep known initials in capitals (US, USDA, BLM, BIA).
5. **Name order.** List every dam whose title would change with OpenStreetMap's name first, with counts by country and 50 examples. Change the order only if the user agrees at the stop.
6. **Hand-checked values.** A small file in `cookbook/`, with a source link per value, that beats every source. It holds the table above. Task 04's `dam_edits` takes over from it.
7. **Largest dams without a year.** One web search each for the 27 named ones, and a look for dams finished since 2015 that GDW lacks. Put what is found in the hand-checked file, with its source. Leave the unnamed 22.
8. **A check before every load.** `dams/load.py` compares years, heights and capacities with GDW by source, prints the worst 20, and refuses to load past a set share of disagreement.
9. **Records v2 and tiles v6**, at new paths. Keep the block shapes in the bucket this time, so task 04 can rebuild tiles without the records job.
10. Tests for each rule, with Garrison, Rufus Woods, Voëlvlei and Oroville as cases.

### naturewatch-app

11. **No flicker.** A vector layer whose tiles do not depend on the year keeps its source and layers when the year changes, and only its filters change. This covers Dams, Mines and Oil and gas. Raster layers stay as they are. An open card still closes.
12. A migration only if the hand-checked years need a `sources` row.
13. Move the catalog to v6 and update the counts in `docs/user/data.md` and the paths in `docs/blueprint.md`.
14. Browser check: the dams named here, and frames captured during a year change on Dams, Mines and Oil and gas.

## Stop for approval

Stop once, after the rules run on the United States, Norway and South Africa on the laptop. Show the disagreement counts before and after, the matches lost, the 50 name examples, the years found, and the revised cost. Approval then covers the full records and tiles jobs, the hosted reload and any migration.

Expected cost: about $0.20 of Batch, from task 02's actual runs. The searches run in the session: about 30, or under $1 at the parcel's estimate of $0.03 a dam.

## Do not

- Do not let GDW's year replace a register's year only because they differ.
- Do not load the hosted table or publish tiles before the stop.
- Do not delete v5 until the app no longer reads it.
- Do not build `dam_edits` or an admin control; that is task 04.

## Done when

- The dams named here show their own details.
- The disagreement with GDW is recorded before and after, and the load check guards it.
- The hosted table and v6 hold the corrected records, and the app reads v6.
- A year change on Dams, Mines and Oil and gas shows no empty frame.
- Tests pass in both repos, with one pull request in each, linking the other.

## How to work

Branch `fix/task-03b-dam-record-fixes` in both repos: from `develop` here, from `main` in naturewatch-analysis. Approving this file approves the laptop runs, the searches and a Batch pilot under $0.05. Do this task only. Do not commit secrets, and do not add AI or tool attribution.
