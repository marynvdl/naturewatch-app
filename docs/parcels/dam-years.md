# Parcel: Dam Years

Gives each dam a start year, so the main timeline filters the Dams layer. Each dam becomes one record with one card. Builds on the [Water](../archive/parcels/water.md) parcel, which made the layer.

*Defined 12 December 2026, from the Water parcel's Deferred section. It goes before [Stats Ledger](stats-ledger.md).*

## Goal

With Dams on, the timeline hides dams dated after the chosen year. A click on any dam, reservoir or wall opens one card, at any zoom where the feature is drawn. The card gives the dam's year and the year's source, and whether the dam is full or partial. Every dam has a point. At high zoom the point is drawn while the reservoir is still too small to see. An admin can set a dam's year and barrier from its card, and an admin reviews the edit, who may be the same one.

## Sources

The year comes from the first source in this list that has one:

1. **National registers**: South Africa's List of Registered Dams (matched by name and river), the US National Inventory of Dams and Norway's NVE dams (matched by position). On 12 December 2026 the user put them before Global Dam Watch, whose GRanD years often date a raising. On 14 December the user chose to add every register we can reach.
2. **Global Dam Watch v1.0** `YEAR_DAM` and OpenStreetMap `start_date`, already in the seeds. Global Dam Watch dates 15,229 of its 41,145 dams. `start_date` is rare: 4 of 2,261 dams in Kruger.
3. **Wikidata**: official opening (`P1619`), else service entry (`P729`), else inception (`P571`). CC0, matched by place and name.

An approved edit beats every source.

## Design

- **A dam is its reservoir.** The water has the ecological impact; the wall and the point are secondary shapes. `dam_id` is `gdw:<GDW_ID>`, else `osm:<reservoir osm_id>`, else `osm:<wall osm_id>`. A wall or point that belongs to a reservoir takes its `dam_id`.
- **One point per dam.** It is drawn at every zoom. It sits inside the reservoir (its pole of inaccessibility), else at the middle of the wall, else at the Global Dam Watch point. From zoom 10 the point is drawn only while the reservoir is under a size set for each zoom.
- **Slim tiles.** Reservoir polygons, walls from zoom 10, and the points carry only `dam_id`, `since`, `barrier`, `named` (whether the dam has a row) and `area_km2` for the point rule. Canals, weirs, pipelines and wastewater ponds in `works` keep their cards in the tiles.
- **`dams` table in Supabase.** One row per dam that has a name, a year or Global Dam Watch data:
  - `dam_id`;
  - the name and other names, river and country;
  - `since`, `year_source` and `year_url`;
  - `barrier`;
  - height, capacity, power, main use, operator, owner and the Wikipedia article, chosen by the user on 14 December 2026.

  Every attribute is stored once. A click fetches the row by `dam_id`. An unnamed OpenStreetMap wall without a row shows its kind and source from the tile. The analysis build loads the table, in the way the places layer is loaded. Everyone reads it; only admins write.
- **Barrier**: `full`, `partial`, `offstream` or `unknown`. A partial barrier lets the river flow past, so it will weigh less in combined pressure. Partial is a Global Dam Watch lock or low permeable dam, and every OpenStreetMap weir (the user's choice, 14 December 2026). Offstream is a Global Dam Watch offstream dam. Full is any other Global Dam Watch dam or a dam with a mapped wall. The rule is in the `dam-records-v1` recipe.
- **Timeline.** Main timeline, cumulative, 2016–2025, as for Mines (`yearProperty`). A dam shows from its year on, and an undated dam shows in every year. Years before 2016 appear only on the card. On 12 December 2026 the user moved the timeline into task 03: the v3 tiles carry the year only from zoom 10, not on matched walls, and Global Dam Watch dates only 89 dams after 2016.
- **Dam edits.** A `dam_edits` table holds these columns:
  - `dam_id`;
  - `field` (`since` or `barrier`) and `value`;
  - `source_url` and `note`;
  - the clicked point, since `dams` has no position, and the barrier the card showed;
  - `replaced`, the values the edit replaced, for setting it back;
  - the review columns and RLS of `layer_corrections`.

  An admin edits from the dam's card, and approves the edit at once or submits it for review (the user's choice, 16 December 2026). Edits are reviewed in the corrections queue, under **Dams**, with plain labels. Approving an edit updates the `dams` row. The map applies an approved `since` at once, with a `match` on `dam_id`, until the next tiles build folds it in.

## Deferred

- **AI year suggestions.** A web search by an AI model for named dams still without a year, with a source link that a person reviews. On 12 December 2026 the user deferred it on cost: the task 01 estimate was about $0.03 a dam on the cheapest model, mostly for web searches at $10 per 1,000.
- **End years.** Global Dam Watch `REM_YEAR` and `TIMELINE` (Removed, Destroyed, Replaced) cover a few dozen dams. An end year needs an end filter on the map.
- **Dam names as places.** Searching the `dams` table by name, as places are searched.
- **Edits to the name and other attributes** in `dam_edits`, and an edit that removes a year ("Not dated").
- **Mine years, ids and edits.** Mines are merged clusters without a stable id.
- **Wikipedia's dam lists.** Left out on 14 December 2026: the South Africa list added one year beyond Wikidata.
- **JRC Global Surface Water.** The first year a reservoir holds water, from 1984 to 2021. Deferred by the user on 14 December 2026: in the Kruger window it dated 127 more dams, but only 3 after 2016, where the timeline would change, and the JRC download runs at about 65 KB a second. Earth Engine would cost nothing once a project is registered. The sample and costs are in naturewatch-analysis `dams/README.md`.
- **Completion years for China's reservoirs.** A University of Hong Kong dataset dates every reservoir there over 0.01 km³ (datahub.hku.hk, item 30305068). Its licence is CC BY-NC 4.0, so it needs a decision first.
- **More national registers.** Spain's completion years are due on MITECO's site in 2026, and its download refused the script. India's National Register of Large Dams answered HTTP 401. Brazil's SNISB has positions but no build year. South Africa's Category 1–3 overlay (KMZ) would give its register positions; its download was not found.
- **The pressure weight of a partial dam**, set in [Pressure and Cores](pressure-and-cores.md).
- **Sharper reservoir outlines** stay in the Water parcel's Deferred section.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop` in naturewatch-app, or into `main` in naturewatch-analysis. Task files are written when a task starts.

- [x] [Task 01 — Dam model and free year sources: sample](../archive/tasks/task-01-dam-model-sample.md) — naturewatch-analysis
  - *Goal:* On the Kruger, Orange and Laos windows and all of South Africa, build the `dam_id` rule, the one-point rule and the barrier rule. Match Wikidata, Wikipedia's dam lists and the South African register. Count the years each source adds. For each property a source carries, count how often it fills a card gap, so the user can choose the card properties. Estimate the row count and table size. Match the other national registers the user can reach. Price Global Surface Water (the public JRC tiles or Earth Engine). Write the global cost and stop for approval.
- [x] [Task 02 — Dam records and slim tiles v4](../archive/tasks/task-02-dam-records-tiles-v4.md) — both repos
  - *Goal:* An app migration adds the `dams` table. After approval, the analysis build writes the dam records from the task 01 sources and loads them into the hosted table. It then publishes `water/2026-10/v5/water.pmtiles` with the slim shapes and one point per dam. Record the run cost.
- [x] [Task 03 — Dam cards and the timeline](../archive/tasks/task-03-dam-cards-timeline.md) — naturewatch-app
  - *Goal:* Move the catalog to v5 and the point rule. Put Dams on the timeline: `yearProperty: since` on the dam and reservoir parts, years cumulative 2016–2025. A click at any zoom fetches the row by `dam_id`. The card shows the year, its source link and the barrier. Update `docs/blueprint.md` and `docs/user/data.md`. Run the tests and a browser check.
- [x] [Task 03b — Dam record fixes](../archive/tasks/task-03b-dam-record-fixes.md) — both repos
  - *Goal:* Match the registers and Wikidata to the right dam, drop impossible values, add the years the user checked, and publish records v2 and tiles v6. Keep the map drawn while the timeline year changes.
- [x] [Task 04 — Dam edits](../archive/tasks/task-04-dam-edits.md) — both repos
  - *Goal:* The app adds the `dam_edits` migration, the edit action on the card for admins, the review view in the corrections queue and the live apply on the map. The analysis tiles build reads approved edits.

## Done when

The timeline filters dams. Every dam has a `dam_id` and one point. A click at any zoom where a dam is drawn shows one card from the `dams` table, with its year source and barrier. Admins can edit a year and a barrier, and review the edits. The samples were approved before the global runs, and the costs are in `cookbook/README.md` in naturewatch-analysis. The tests pass. No production deploy.
