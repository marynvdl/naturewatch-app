# Parcel: Dam Years

Gives each dam a start year, so the main timeline filters the Dams layer. Each dam becomes one record with one card. Builds on the [Water](../archive/parcels/water.md) parcel, which made the layer.

*Defined 12 December 2026, from the Water parcel's Deferred section. It goes before [Stats Ledger](stats-ledger.md).*

## Goal

With Dams on, the timeline hides dams dated after the chosen year. A click on any dam, reservoir or wall opens one card, at any zoom where the feature is drawn. The card gives the dam's year and the year's source, and whether the dam is full or partial. Every dam has a point. At high zoom the point is drawn while the reservoir is still too small to see. An admin can set a dam's year and barrier from its card, and review suggested years.

## Sources

The year comes from the first source in this list that has one:

1. **Global Dam Watch v1.0** `YEAR_DAM` and OpenStreetMap `start_date`, already in the seeds. Global Dam Watch dates 15,229 of its 41,145 dams. `start_date` is rare: 4 of 2,261 dams in Kruger.
2. **Wikidata** inception (`P571`) or service entry (`P1619`), CC0, matched by place and name. Then **Wikipedia's dam lists**.
3. **National registers**, starting with South Africa's List of Registered Dams. Task 02 chooses which others to add.
4. **An AI web search** for named dams still without a year. It suggests a year with a source link, and a person reviews it.
5. **JRC Global Surface Water** history: the first year a reservoir holds water, from 1984. It covers only what remains. A reservoir with water in 1984 is stored as "before 1985".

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
  - the properties the user chooses in task 02, such as owner, operator, height, capacity and main use.

  Every attribute is stored once. A click fetches the row by `dam_id`. An unnamed OpenStreetMap wall without a row shows its kind and source from the tile. The analysis build loads the table, in the way the places layer is loaded. Everyone reads it; only admins write.
- **Barrier**: `full`, `partial` or `unknown`. A partial dam lets the river flow past its wall, so it will weigh less in combined pressure. Task 02 sets the rule from:
  - OpenStreetMap weir and run-of-river tags;
  - Global Dam Watch use and power;
  - whether the wall crosses the whole river.
- **Timeline.** Main timeline, cumulative, 2016–2025, as for Mines (`yearProperty`). A dam shows from its year on, and an undated dam shows in every year. Years before 2016 appear only on the card.
- **Dam edits.** A `dam_edits` table holds these columns:
  - `dam_id`;
  - `field` (`since` or `barrier`) and `value`;
  - `source_url` and `note`;
  - `origin` (`admin` or `ai`);
  - the review columns and RLS of `layer_corrections`.

  An admin edits from the dam's card, and AI suggestions arrive as submitted rows. They are reviewed in the corrections queue, with plain labels. Approving an edit updates the `dams` row. The map applies an approved `since` at once, with a `match` on `dam_id`, until the next tiles build folds it in.

## Deferred

- **End years.** Global Dam Watch `REM_YEAR` and `TIMELINE` (Removed, Destroyed, Replaced) cover a few dozen dams. An end year needs an end filter on the map.
- **Dam names as places.** Searching the `dams` table by name, as places are searched.
- **Edits to the name and other attributes** in `dam_edits`.
- **Mine years, ids and edits.** Mines are merged clusters without a stable id.
- **National registers** beyond those task 02 chooses.
- **The pressure weight of a partial dam**, set in [Pressure and Cores](pressure-and-cores.md).
- **Sharper reservoir outlines** stay in the Water parcel's Deferred section.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop` in naturewatch-app, or into `main` in naturewatch-analysis. Task files are written when a task starts.

- [ ] Task 01 — Dams on the timeline — naturewatch-app
  - *Goal:* Set `yearProperty: year` on the dams and reservoirs parts, using the Global Dam Watch year already in the v3 tiles. Make the layer's years cumulative 2016–2025, and update the info text and `docs/user/data.md`. Run the catalog tests and a browser check.
- [ ] Task 02 — Dam model and free year sources: sample — naturewatch-analysis
  - *Goal:* On the Kruger, Orange and Laos windows and all of South Africa, build the `dam_id` rule, the one-point rule and the barrier rule. Match Wikidata, Wikipedia's dam lists and the South African register. Count the years each source adds. For each property a source carries, count how often it fills a card gap, so the user can choose the card properties. Estimate the row count and table size. Price Global Surface Water (the public JRC tiles or Earth Engine) and the AI search on 50 dams. Write the global cost and stop for approval.
- [ ] Task 03 — Dam records and slim tiles v4 — both repos
  - *Goal:* An app migration adds the `dams` table. After approval, the analysis build writes the dam records from the task 02 sources and loads them into the hosted table. It then publishes `water/2026-10/v4/water.pmtiles` with the slim shapes and one point per dam. Record the run cost.
- [ ] Task 04 — Dam cards from the table — naturewatch-app
  - *Goal:* Move the catalog to v4, `yearProperty: since` and the point rule. A click at any zoom fetches the row by `dam_id`. The card shows the year, its source link and the barrier. Update `docs/blueprint.md` and `docs/user/data.md`. Run the tests and a browser check.
- [ ] Task 05 — Dam edits — both repos
  - *Goal:* The app adds the `dam_edits` migration, the edit action on the card for admins, the review view in the corrections queue and the live apply on the map. The analysis tiles build reads approved edits.
- [ ] Task 06 — AI year suggestions — naturewatch-analysis
  - *Goal:* An AI web search looks for a year and a source link for each named dam still without a year. A priced sample comes first, then stop for approval. The approved run writes submitted `dam_edits` rows with `origin = ai`.
- [ ] Task 07 — Global Surface Water for the rest, tiles v5 — both repos
  - *Goal:* Date the reservoirs still without a year from the first year with water. Rebuild the records and tiles with the accepted edits, after a pilot and cost approval, and move the catalog URL.

## Done when

The timeline filters dams. Every dam has a `dam_id` and one point. A click at any zoom where a dam is drawn shows one card from the `dams` table, with its year source and barrier. Admins can edit a year and review suggestions. The samples were approved before the global runs, and the costs are in `water/README.md` in naturewatch-analysis. The tests pass. No production deploy.
