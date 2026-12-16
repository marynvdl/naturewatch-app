# Task 03 — Dam cards and the timeline

Parcel: [Dam Years](../../parcels/dam-years.md).

Repository: naturewatch-app. Start from `develop`. Task 02 is merged (analysis #63, app #524), the hosted `dams` table is loaded, and `water/2026-10/v5/water.pmtiles` is published.

## Goal

The Dams layer reads the v5 archive. The main timeline hides dams dated after the chosen year. A click on a dam's dot, wall or reservoir, at any zoom where it is drawn, opens the same card. The card reads the dam's row from the `dams` table and shows its year, the year's source and the barrier.

## Facts already stored

- **Archive.** `https://storage.googleapis.com/nature-watch-tiles/water/2026-10/v5/water.pmtiles`, zooms 2–13, with the layers `dams`, `reservoirs` and `works`. The run record is `dams/README.md` in naturewatch-analysis.
- **Dots.** `dams` holds one point per dam: Global Dam Watch dams from zoom 2 (41,145) and the rest from zoom 8 (1,340,798 in all). The point rule is in the tiles: from zoom 10 a point ends at the zoom where its reservoir is big enough to see. Walls are in the same layer from zoom 10, as lines or polygons.
- **Properties.** Points, walls and reservoirs carry `dam_id`, `since` (when dated), `barrier` and `named`, at every zoom. `named` is true when the dam has a row. Points and reservoirs also carry `area_km2`; a wall of a dam without a row carries `kind` and `source`. The v3 card properties and `gdw_id` are gone from both layers. `works` keeps its v3 properties, and a weir also has `barrier: partial`.
- **Table.** `public.dams` has 257,249 rows, keyed by `dam_id`. The anon key reads it. `year_source` references `sources`, which has the title and url.
  - 67,327 rows have `since`, 2,369 have `before_year` ("built before"), and 187,553 have neither.
  - 471 dams are dated 2017–2025, so the timeline changes little. 13 are dated after 2025 and never show.
  - `barrier` is `unknown` on 89,481 rows, and on 966,089 of all dams.
  - `year_url` is empty for the South Africa and Norway registers. One link has no dam id, five contain spaces and five are not web addresses.
  - `main_use` is as each source wrote it, in mixed capitals; 1,655 rows say "Kraftproduksjon" (Norwegian for power production).
- **Dams without a row.** About 1.08 million. An `osm:` id gives the OpenStreetMap page.
- **App code.**
  - `src/catalog/featureLayers.ts` draws the parts, filters by `yearProperty` (added for Mines) and finds the clicked feature. Only fills, lines and points are clickable; dots are not. A click counts within 6 px.
  - `src/catalog/useFeatureCard.ts` opens the card from tile properties only.
  - `usePlaceBoundaries.ts` skips a place when `featureAt` finds a feature, so a feature wins over the place under it.
  - `card.ref`, `standsFor` and `referencedFeature` exist only for the v3 walls that named their Global Dam Watch dam.
  - `countryName` in `src/places/display.ts` turns an ISO code into a name.

## Do this

1. **Catalog** (`layers.json`, `water`):
   - All three parts read v5. `source.version` becomes `v5`.
   - `dams` and `reservoirs` set `yearProperty: since` and a `cardMinZoom` of 2. `works` is unchanged: no year, cards from zoom 10.
   - Years 2016–2025, `cumulative`, as for Mines. Canals, weirs, pipelines and wastewater ponds then show in every year.
   - Dots grow smoothly from the 1.5 px dot at zoom 9 to 4 px at zoom 13, so the many small dams do not cover the map at zoom 10. Colours stay.
2. **Clicks at any zoom.** A part whose cards open while it is drawn as dots makes its dots clickable. Energy, Mines and Oil and gas dots stay as they are. A dot counts within 3 px, not 6, so a park stays easy to choose between dots. Among the features within reach, the nearest dot wins.
3. **Reading the row.** New `src/catalog/dams.ts`: read one `dams` row with its source's title and url, by `dam_id`.
   - The card opens at once with what the tile knows, then fills in. A slow answer for an earlier click never replaces a later card.
   - Rows are kept for the session, so a second click does not ask again. A failed read is not kept.
   - `named: false` sends no request.
   - If the read fails, the card keeps the tile's facts and says "Details could not be loaded."
   - The catalog names the lookup on the part (`card.record: "dams"`), so no layer id is written into the card code.
4. **The card**, the same for a dam's dot, wall and reservoir:
   - Title: the name, else "Unnamed dam".
   - Rows, empty ones hidden:
     - Built: "1937", "Before 1985" or "Not dated";
     - Year source: the source's title, linked to `year_url` when it is a whole web address, else to the source's url;
     - River barrier: "Full: blocks the river", "Partial: the river flows past", "None: off the river" or "Not known";
     - other names (at most three), river, country, height, capacity, power, main use, operator and owner;
     - reservoir area, from the tile.
   - Links: the Wikipedia article, and the OpenStreetMap page for an `osm:` id.
   - "Kraftproduksjon" reads "Hydroelectric", and main uses start with one capital. Nothing else is translated.
   - The card stays inside the map when the loaded rows make it taller.
   - Moving the timeline closes the card, as now. `works` cards are unchanged.
5. **Remove what v5 leaves unused.** `card.ref`, `standsFor` and `referencedFeature`, with their schema, types and tests, after checking that no other layer uses them.
6. **Info card.** Update the Dams text: dots from zoom 2 and 8, a click at any zoom, how the timeline works, that most dams have no known year and show in every year, the barrier, and the added sources (the South Africa, US and Norway registers, and Wikidata).
7. **Tests.**
   - Catalog: the v5 url, years, `yearProperty` on two parts and not on `works`, the zooms and the card.
   - Clicks: a dam dot opens a card at zoom 5; a Mines dot does not; the 3 px reach.
   - Card: each year form, each barrier word, a bad `year_url`, a dam without a row, a failed read, and a late answer after a second click.
   - Energy, Mines, Oil and gas and Transport catalog blocks are unchanged.
8. **Docs**, each fact once:
   - `docs/user/data.md`, Dams: sources, tile address, card, year and barrier.
   - `docs/user/using-the-map.md`: the Dams row in the layer table.
   - `docs/blueprint.md`: the v5 address, and that the map reads `dams` by `dam_id` on a click.
9. **Browser check** with the `browser-check` skill, wide and narrow, against the hosted `dams` table (read only):
   - zoom 2 and zoom 5, with a card from a dot at 5;
   - Kruger at zooms 8, 10 and 13, with a card from a dot, a wall and a reservoir of one dam;
   - a dam in South Africa, the United States and Norway, for the year source links;
   - a "Before" year, an undated dam and a dam without a row;
   - a dam dated after 2016, at timeline years before and after it;
   - a click on a park between dots, which still opens the park;
   - both basemaps, the Kinds toggles, and Mines with Dams.

## Do not

- Do not change the archive, the records, the hosted table or any migration. If the map cannot work with them, stop and ask.
- Do not add dam edits, name search or an admin control; edits are task 04.
- Do not change how another layer looks or behaves, or the timeline's range.
- Do not delete the v3 archive; the deployed app reads it until this is released.
- Do not open a pull request from `develop` into `main`.

## Done when

- At a timeline year, dams dated after it are hidden, as dots, walls and reservoirs, and undated dams stay.
- A click on a dam at any zoom where it is drawn opens one card with its year, year source and barrier, from the `dams` table when it has a row.
- Nothing in the app reads v3.
- The catalog suite, type-check and lint pass, and the browser check is reported.
- The docs match.

## How to work

Branch `feat/task-03-dam-cards-timeline` from `develop`. Approving this file approves the plan; no hosted or billable step is needed. Do this task only. Do not commit secrets, and do not add AI or tool attribution.
