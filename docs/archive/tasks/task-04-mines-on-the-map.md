# Task 04 — Mines on the map

Parcel: [Mines](../parcels/mines.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-app. Start from `develop`. Task 03 is merged (analysis #58, app #513), and `mines/2026-10/v1/mines.pmtiles` is published.

## Goal

Replace the Mines placeholder with the published layer in the Pressures group. It draws mine and quarry footprints from one vector archive, as dots to zoom 7 and outlines after. The timeline year shows the mines there were by then. From zoom 10 a click on a footprint opens its card. A person can turn each kind on and off. A Mines correction records the kind. The layer names its sources, releases and attribution.

## Facts already stored

- **Archive.** `https://storage.googleapis.com/nature-watch-tiles/mines/2026-10/v1/mines.pmtiles`, one vector MVT archive with the layer `mines`, zooms 2–13. It answers 206 with CORS for `http://localhost:5173` and the immutable cache header. The recipe is `cookbook/recipes/mines-2026-10-v1.yaml` in naturewatch-analysis. The run record is `mines/README.md` there. There is no raster: Mines is vector only.
- **Features.** Overlapping footprints are merged into one mine, split into parts by first year and kind.
  - To zoom 7, each mine is one point. It carries `sources`, `kind` (its largest part's) and `since` (the mine's earliest year).
  - From zoom 8, each part is a polygon carrying `sources`, `kind` and `since`.
  - From zoom 10, each part also carries the mine's `names`, `operators` and `resources`, each joined by "; ", and `area_km2`, the mine's merged area.
  - A field is missing where no footprint records it.
- **Values.**
  - `kind` is `mine`, `quarry`, `mine_waste`, `ash` or `landfill`.
  - `since` is a year from 1990 to 2022 (1990, 1995 and 2000 stand for 1985–1990, 1991–1995 and 1996–2000). It is missing on an undated part, which shows in every year.
  - `sources` is a bit per source: 1 Tang and Werner, 2 Xu et al., 4 OpenStreetMap quarry, 8 mine waste, 16 ash and 32 landfill.
- **Sources.**
  - Tang and Werner 2023, Global mining footprint (doi:10.1038/s43247-023-00805-6, data doi:10.5281/zenodo.7894216), CC BY 4.0.
  - Xu et al. 2026, Global surface mining and land reclamation 1985–2022, version 3 (doi:10.5194/essd-18-6293-2026, data doi:10.5281/zenodo.22922125), CC BY 4.0.
  - Overture Maps release `2026-10-21.0`, base land use, from OpenStreetMap: © OpenStreetMap contributors, Overture Maps Foundation, ODbL-1.0.
  - The archive metadata carries the three attributions.
- **Year.** The user chose on 7 December 2026 that Mines follows the map's timeline, which runs from 2016 to 2025, rather than a selector of its own. At a timeline year, Mines shows the parts and dots dated up to that year, and every undated one. Years before 2016 cannot be chosen.
- **Water is the pattern.** Its `tiles.features` parts are in `src/catalog/featureLayers.ts`, `useFeatureCard.ts`, `FeatureCard.vue`, and the Kinds toggles in `DrawerComponent.vue`. A `vector` layer draws only its parts. A part names `pointMaxZoom`, `cardMinZoom`, `groupProperty`, `toggleEach` and its groups. A card row has `format` (`group`, `area`), `unit` and `values`. No part filters by year today.
- **The placeholder.** The `mines` entry is `coming-soon`, with the icon `mdi-shovel` (mapped to Lucide `Shovel`), a Stamen watercolor tile URL and years 2016–2022. `docs/user/data.md` and `using-the-map.md` list it as coming soon.
- **Corrections.**
  - A correction names the layer years it applies to: from 2000 to the layer's latest year, as for every layer.
  - A catalog value names the actions that ask for it.
  - Since task 04 of Water, a remove may carry an object value (`20261214100000_correction_remove_kind.sql`), so no migration is needed.
  - On 7 December 2026 the user chose that a Mines correction asks for the kind on Remove and Add. The years the correction applies to say when an added mine was there, so it asks for no first year.
- **Colours in use.**
  - Energy: brown `#7a4a1e`, and greys and blues for its sites.
  - Water: blues.
  - Built and Roads: charcoal.
  - Other layers: pink (Tree loss), red-orange (Fire), orange (Crops), green (Tree height).
  - `mines/preview.html` in naturewatch-analysis has a placeholder palette by kind.
  - The user prefers few hues told apart by shade, and no outlines.

## Do this

1. **Catalog.** Turn `mines` into a published `vector` layer in the threats group:
   - Keep its id, title, small button and the `mdi-shovel` icon.
   - Years: 2016 to 2025, `cumulative`, `since: 1990`.
   - The tooltip and info subtitle name the three sources.
   - Two source links: Tang and Werner, and Xu et al. The info card names Overture.
   - One part, `mines`:
     - Dots to zoom 7 and shapes from 8. Cards from zoom 10.
     - `groupProperty: kind`, with the groups Mine, Quarry, Mine waste, Ash dump and Landfill.
     - `toggleEach`, and dots without weights, as Water's.
2. **Year filter.** Add `yearProperty` to a feature part. While it is set, the part's dots and shapes show only the features whose value is at most the timeline year, and every feature without one. Moving the timeline refilters without reloading the tiles. A card whose feature leaves the filter closes. Mines sets `yearProperty: since`. Water, Energy and every other layer stay as they are.
3. **Colours.** Before fixing the colours, show me two palettes in the browser, on the monochrome and the satellite basemap:
   - the `mines/preview.html` palette;
   - one alternative in shades of one earthy hue, with mine waste and ash told apart, and told apart from Energy's brown and Crops' orange.

   Show each at zoom 2, Kolwezi at zoom 8 and 13, eMalahleni at 13, and the Rhineland at 9 with Energy on. Put the chosen colours in the catalog.
4. **Feature card.** As Water's, from zoom 10, at the click, in the Landscape/Measure panel style.
   - Title: the names, else the kind.
   - Rows: kind, first year (`since`; "Not dated" where missing), operators, resources, area in km², and sources.
   - Sources need a new `bits` row format. It lists the `values` labels of the bits that are set, each label once, so the OpenStreetMap bits read "OpenStreetMap".
   - Hide empty rows.
   - Energy's card rules stand: a feature wins over a place under it; a click elsewhere, a map move or turning Mines off closes the card; it stays inside a narrow screen; while measuring or editing a boundary, a click opens no card.
5. **Kinds filter.** The settings card's **Kinds** lists Mines, Quarries, Mine waste, Ash dumps and Landfills from the part's groups. A kind that is off is hidden, and its open card closes.
6. **Corrections.** Mines' `corrections` block has the actions `remove` and `add`, and one value, **Kind**, on remove and add, with the options Mine, Quarry, Mine waste, Ash dump and Landfill (`mine`, `quarry`, `mine_waste`, `ash`, `landfill`). It is stored as `{"kind": "quarry"}`. The years the correction applies to stay as for every layer. Test a Mines remove and add on the local stack. The admin review queue shows the kind.
7. **Info card.** In the style of Water's, covering:
   - what the layer shows: pits, dumps, tailings, plant, quarries, and mine waste, ash and other landfills;
   - the three sources, and that overlapping footprints are drawn once;
   - that a mine is a dot to zoom 7 and its outline after;
   - how the timeline year works, that years before 2016 cannot be chosen, and that an undated footprint shows in every year;
   - that years show when a mine appeared, not how it grew;
   - a legend of the colours;
   - that a footprint can be clicked from zoom 10;
   - the releases, and the three attributions with their licence links.
8. **Tests.** In the catalog vitest suite, cover:
   - the archive URL, the part's zooms, groups, colours and card rows;
   - the `bits` format;
   - the year filter expression for Mines, and its absence on Water and Energy;
   - the correction value: Kind on remove and add;
   - that the Stamen URL is gone;
   - that Water's and Energy's catalog blocks are unchanged.

   Add a test for the correction form with the Mines value, as the corrections tests do.
9. **Docs.**
   - `docs/user/data.md`: a Mines entry in the shape of Water's, and Mines dropped from the coming-soon sentence.
   - `docs/user/using-the-map.md`: Mines in the layer table, with its timeline meaning; dropped from the coming-soon line; in the corrections paragraph, that a Mines correction asks for the kind.
   - `docs/blueprint.md`: the mines seed and sprout prefixes in the bucket row, the archive in the tiles row, and one sentence in the PMTiles paragraph on the year filter. Do not copy the pipeline procedure.
10. **Browser check.** With the `browser-check` skill, wide and narrow, check:
    - zoom 2;
    - Kolwezi at 8 and 13, with a card;
    - eMalahleni at 13, with a mine waste and an ash card;
    - the Rhineland quarries at 9;
    - an ocean area;
    - the timeline at 2016 and 2025 at Kolwezi;
    - both basemaps;
    - Energy and Mines together;
    - the Kinds toggles;
    - the info card;
    - a card inside a park;
    - a Mines correction on the local stack.

    Look once in Safari on Mac.

## Do not

- Do not change the archive, the recipe, the seed or the sprout. If the paint or the filter cannot work with them, stop and ask.
- Do not change how Water, Energy or any other layer looks or behaves, or the timeline's range.
- Do not add a Mines year selector of its own.
- Do not register the sprout in `sprouts`, add a place stat, or build anything in the parcel's Deferred section.
- Do not add a migration unless the correction value needs one. If they do, stop and ask.
- Do not open a pull request from `develop` into `main`.

## Done when

- Mines turns on in the Pressures group, and the placeholder tiles are gone.
- Dots draw to zoom 7 and outlines after, in the colours the user picked. The ocean stays clear.
- At a timeline year, only the mines dated by then and the undated ones show.
- A click from zoom 10 opens a footprint's card and wins over a place under it.
- Each kind turns on and off from the settings card.
- A Mines correction records its kind on Remove and Add. Roads, Crops and Water corrections are unchanged.
- The info card and the user docs name the three sources and their attributions.
- Water, Energy, Roads, Crops and Built look the same as before.
- The catalog vitest suite, `npm run type-check`, `npm run lint` and the corrections tests pass.
- One pull request into `develop` with the wide and narrow screenshots. Report its address and the required checks. Claude does not merge it.

## How to work

Branch `feat/task-04-mines-on-the-map` from `develop`. Ask when you are not 90% sure. Do this task only. Run the catalog vitest suite before the pull request. Do not commit secrets. Do not add AI or tool attribution.
