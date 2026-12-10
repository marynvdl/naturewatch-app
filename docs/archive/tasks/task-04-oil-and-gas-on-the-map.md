# Task 04 — Oil and gas on the map

Parcel: [Oil and Gas](../parcels/oil-and-gas.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-app. Start from `develop`. Task 03 is merged (analysis #61, app #518), and `oil-gas/2026-10/v1/oil-gas.pmtiles` is published.

## Goal

Add a published Oil and gas layer to the Pressures group. It draws pipelines, facilities and flares at every zoom and wells from zoom 9, from one vector archive. Proposed pipelines are dashed and proposed sites are rings. The timeline year shows what there was by then. From zoom 10 a click opens a feature's card. A person can turn pipelines, wells, flares and facilities on and off. An Oil and gas correction records the kind. The layer names its sources, releases and attribution.

## Facts already stored

- **Archive.** `https://storage.googleapis.com/nature-watch-tiles/oil-gas/2026-10/v1/oil-gas.pmtiles`, one vector MVT archive, zooms 2–13, 836 MB. It answers 206 with CORS for `http://localhost:5173` and the immutable cache header. The recipes are `cookbook/recipes/pipelines-2026-10-v1.yaml` (its `tiles` block holds the layers) and `oil-gas-sites-2026-10-v1.yaml` in naturewatch-analysis. The run record is in `oil_gas/README.md` there. There is no raster.
- **Layers.** Every feature carries its `always` attributes at every zoom, and its card attributes too from zoom 10. A field is missing where the source records nothing.
  - `pipelines`, lines from zoom 2. Always: `since`, `fuel`, `kind`, `source`, `proposed`. Card: `name`, `status`, `owner`, `parent`.
  - `sites`, points from zoom 2. Always: `kind`, `since`, `proposed`. Card: `name`, `operator`, `owner`, `status`, `source`.
  - `wells`, points from zoom 9. Always: `since`, `status`. Card: `name`, `operator`. Every well is OGIM's.
- **Values.**
  - Pipeline `fuel`: `oil`, `gas`, `ngl`, or missing. `kind`: `transmission`, `gathering`, `other`. `source`: `osm`, `gem`, `ogim`. `status`: `operating`, `construction`, `idle`, `mothballed`, `unknown`, `proposed`.
  - Site `kind`: `refinery`, `lng`, `processing`, `compressor`, `terminal`, `platform`, `station`, `injection`, `tank_battery`, `flare`. `source`: `ogim`, `gem` (GEM LNG units only).
  - Site and well `status`: GEM's words in lower case (`operating`, `construction`, `idle`, `mothballed`, `proposed`), or OGIM's in capitals, such as `PRODUCING`, `ABANDONED`, `INJECTING`, `PROPOSED`, `COMPLETED`, `INACTIVE`, `OPERATIONAL`, `OTHER`, `STORAGE, MAINTENANCE, OR OBSERVATION`.
  - `proposed` is 1 on a proposed line or GEM unit, missing otherwise.
  - `since` is a year from 1900 to 2026, missing on an undated feature, which shows in every year.
- **Drops.** Below zoom 8 Tippecanoe dropped the shortest lines and the densest sites; wells lose the densest at zooms 9–11. Zoom 13 is whole.
- **Sources.**
  - Global Energy Monitor, Global Oil Infrastructure Tracker, June 2026, and Global Gas Infrastructure Tracker, October 2026, CC BY 4.0.
  - OGIM v3.1, Environmental Defense Fund and MethaneSAT (O'Brien et al. 2026; Omara et al. 2023), doi:10.5281/zenodo.24505991, CC BY 4.0.
  - Overture Maps release `2026-10-21.0`, base infrastructure, from OpenStreetMap: © OpenStreetMap contributors, Overture Maps Foundation, ODbL-1.0.
  - The archive metadata carries the three attributions.
- **Mines is the pattern.** `tiles.features` parts are in `src/catalog/featureLayers.ts`, `useFeatureCard.ts`, `FeatureCard.vue`, and the Kinds toggles in `DrawerComponent.vue`. A part names `cardMinZoom`, `groupProperty`, `toggleEach`, `yearProperty` and its groups. A card row has `format` (`group`, `area`, `bits`), `unit`, `values` and `missing`. Groups that share a colour are one toggle today, labelled with their plural labels joined. No part draws dashes or rings.
- **Year.** As Mines: the timeline runs 2016–2025, and `yearProperty: since` shows the features dated up to the timeline year and every undated one.
- **Choices made by the user on 10 December 2026.**
  - Four Kinds toggles: Pipelines, Wells, Flares and Facilities. Every facility kind shares one colour and one toggle. The card still names the exact kind.
  - An Oil and gas correction asks for the kind on Remove and Add, with the same four options.
  - A proposed site is a ring in its kind's colour.
- **Corrections.** A remove may carry an object value since task 04 of Water, so no migration is needed.
- **Colours in use.** Energy: brown `#7a4a1e`, and greys and blues for its sites (its oil and gas plants `#404040`). Mines: ochre `#b07a12`. Dams: blue `#3182bd`. Built and Transport: charcoal. Tree loss pink, Fire red-orange, Crops orange, Tree height green. The user prefers few hues told apart by shade, and no outlines.

## Do this

1. **Catalog.** Add `oil-and-gas`, titled Oil and gas, a published `vector` layer in the threats group after Energy:
   - A small button with the icon `mdi-oil`, mapped to Lucide `Fuel`.
   - Years: 2016 to 2025, `cumulative`, `since: 1900`.
   - The tooltip and info subtitle name the three sources and releases. Source links to GEM and OGIM; the info card names Overture.
   - Three parts of the archive, each with `yearProperty: since` and `cardMinZoom: 10`, drawn wells under sites under pipelines:
     - `pipelines`: lines at every zoom, one group Pipeline.
     - `sites`: points at every zoom, `groupProperty: kind`, a group per kind. Flare has its own colour. The nine facility kinds share a colour and one toggle.
     - `wells`: points from zoom 9, one group Well.
2. **Proposed.** Add `proposedProperty` to a feature part. Where the feature has it, a line is dashed and a point is a ring in its group colour. The pipelines and sites parts set `proposedProperty: proposed`. Every other layer stays as it is.
3. **Shared toggle.** Add `toggleLabel` to a feature group. Groups that share a colour and a `toggleLabel` are one toggle with that label, Facilities. Groups without one keep today's joined label, so Energy's toggles read as before.
4. **Colours.** Before fixing them, show me two palettes in the browser, on the monochrome and the satellite basemap, each in shades of one hue told apart from the colours in use: one violet, one slate. Show each at zoom 2, the Niger Delta at 8 and 13, the Permian at 9 and 13, Alberta at 7, and the North Sea at 8 with Energy on. Put the chosen colours in the catalog.
5. **Feature cards.** As Mines', from zoom 10, at the click, in the Landscape/Measure panel style.
   - Pipeline: title the name, else Pipeline. Rows: Kind (group), Use (`kind`: Long-distance, Gathering, Other), Carries (`fuel`: Oil, Gas, Natural gas liquids), Status, Owner, Parent company, Start year (`since`, "Not dated" where missing), Source (OpenStreetMap, Global Energy Monitor, OGIM).
   - Site: title the name, else the kind. Rows: Kind (group), Status, Operator, Owner, First year, Source.
   - Well: title the name, else Well. Rows: Kind, Status, Operator, Spud year.
   - Status rows give each known value in plain sentence case, such as "Under construction", "Producing" or "Storage, maintenance or observation". An unknown value shows as stored.
   - Hide empty rows. The card rules of Energy and Mines stand: a feature wins over a place under it; a click elsewhere, a map move, turning the layer or the feature's kind off, or the timeline leaving it out closes the card; it stays inside a narrow screen; while measuring or editing a boundary, a click opens no card.
6. **Kinds filter.** The settings card's **Kinds** lists Pipelines, Wells, Flares and Facilities. A kind that is off is hidden.
7. **Corrections.** The `corrections` block has the actions `remove` and `add`, and one value, **Kind**, on both, with the options Pipeline, Well, Flare and Facility (`pipeline`, `well`, `flare`, `facility`), stored as `{"kind": "pipeline"}`. Test an Oil and gas remove and add on the local stack. The admin review queue shows the kind.
8. **Info card.** In the style of Mines', covering:
   - what the layer shows: pipelines, wells, facilities by kind, flares and LNG terminals; what is left out (gas distribution, water and CO₂ lines, fields, equipment; shelved, cancelled and retired projects);
   - the three sources, and that where lines of different sources run side by side the best route is drawn once with GEM's details;
   - that wells show from zoom 9, cover 27 countries and are mostly in the United States and Canada, and that some lines are schematic outside places that publish them;
   - that proposed lines are dashed and proposed sites are rings;
   - how the timeline year works, that years before 2016 cannot be chosen, and that undated features show in every year;
   - that the densest wells and sites and the shortest lines are thinned when zoomed out;
   - a legend of the colours, and that a feature can be clicked from zoom 10;
   - the releases, and the three attributions with their licence links.
9. **Tests.** In the catalog vitest suite, cover:
   - the archive URL, the parts' zooms, groups, colours, year property and card rows;
   - `proposedProperty`: the dash and ring paint for Oil and gas, and its absence on Mines, Dams and Energy;
   - `toggleLabel`: Oil and gas's four toggles, and Energy's toggles unchanged;
   - the correction value: Kind on remove and add;
   - that the Mines, Dams and Energy catalog blocks are unchanged.

   Add a test for the correction form with the Oil and gas value, as the corrections tests do.
10. **Docs.**
    - `docs/user/data.md`: an Oil and gas entry in the shape of Mines'.
    - `docs/user/using-the-map.md`: Oil and gas in the Pressures list and the layer table, with its timeline meaning; in the corrections paragraph, that an Oil and gas correction asks for the kind.
    - `docs/blueprint.md`: the two seed and sprout prefixes in the bucket row, the archive in the tiles row, and one sentence in the PMTiles paragraph on `proposedProperty` and `toggleLabel`. Do not copy the pipeline procedure.
11. **Browser check.** With the `browser-check` skill, wide and narrow, check:
    - zoom 2;
    - the Niger Delta at 8 and 13, with a pipeline, a flare and a platform card;
    - the Permian at 9 and 13, with a well card;
    - a proposed line and a proposed LNG unit;
    - the North Sea at 8, and an ocean area away from platforms;
    - the timeline at 2016 and 2025 in the Permian;
    - both basemaps;
    - Energy and Oil and gas together;
    - the Kinds toggles;
    - the info card;
    - a card inside a park;
    - an Oil and gas correction on the local stack.

    Look once in Safari on Mac.

## Do not

- Do not change the archive, the recipes, the seeds or the sprouts. If the paint or the filter cannot work with them, stop and ask.
- Do not change how Mines, Dams, Energy or any other layer looks or behaves, or the timeline's range.
- Do not add a year selector of the layer's own.
- Do not register the sprouts in `sprouts`, add a place stat, or build anything in the parcel's Deferred section.
- Do not add a migration. If the correction value needs one, stop and ask.
- Do not open a pull request from `develop` into `main`.

## Done when

- Oil and gas turns on in the Pressures group.
- Pipelines, facilities and flares draw at every zoom and wells from zoom 9, in the colours the user picked. Proposed lines are dashed and proposed sites are rings.
- At a timeline year, only the features dated by then and the undated ones show.
- A click from zoom 10 opens a feature's card and wins over a place under it.
- Pipelines, Wells, Flares and Facilities turn on and off from the settings card.
- An Oil and gas correction records its kind on Remove and Add. Mines, Dams, Crops and Transport corrections are unchanged.
- The info card and the user docs name the three sources and their attributions.
- Mines, Dams, Energy, Transport, Crops and Built look the same as before.
- The catalog vitest suite, `npm run type-check`, `npm run lint` and the corrections tests pass.
- One pull request into `develop` with the wide and narrow screenshots. Report its address and the required checks. Claude does not merge it.

## How to work

Branch `feat/task-04-oil-and-gas-on-the-map` from `develop`. Ask when you are not 90% sure. Do this task only. Run the catalog vitest suite before the pull request. Do not commit secrets. Do not add AI or tool attribution.
