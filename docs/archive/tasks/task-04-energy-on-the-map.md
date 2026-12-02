# Task 04 — Energy on the map

Parcel: [Energy](../parcels/energy.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-app. Start from `develop`. Task 03 is merged in both repos, and both archives are published.

## Goal

Add an Energy layer to the threats group. It draws two archives: power lines as a raster share, with voltage class at zoom 11, and power sites as dots to zoom 9, then as shapes. From zoom 10 a click on a site opens its card. The layer names the Overture release and the attribution.

## Facts already stored

- **Power lines.** `https://storage.googleapis.com/nature-watch-tiles/energy/2026-10/v1/power-lines.pmtiles`. It uses the roads encoding: 512 px palette PNGs, zooms 0–11, red carries the value, and index 0 is transparent.
  - Below zoom 11 there are 8 shades in √(share / 0.1).
  - At zoom 11, red = voltage class × 4. Class 1 is distribution (under 50 kV), 2 sub-transmission (50–200 kV), 3 transmission (200–330 kV), and 4 extra-high (330 kV and up). So the values are 4, 8, 12 and 16.
  - The recipe is `cookbook/recipes/power-lines-2026-10-v1.yaml` in naturewatch-analysis.
- **Power sites.** `https://storage.googleapis.com/nature-watch-tiles/energy/2026-10/v1/power-sites.pmtiles`. It is vector MVT with layer `sites`, zooms 2–14.
  - To zoom 9 each site is a point carrying only `group` and `w_<group>`. Points within 4 screen px merge, keeping `point_count` and summing each `w_<group>`.
  - From zoom 10 each site is its own shape, a polygon or a point. It carries `class`, `group`, `area_m2`, and the card fields `name`, `operator`, `source`, `method`, `output`, `voltage`, `start_date` and `osm_id`. `osm_id` is `n`, `w` or `r` followed by the number.
  - Groups, dirtiest first: `coal`, `fossil` (oil and gas), `nuclear`, `bio_waste`, `hydro`, `wind`, `solar`, `other`, `storage`, and `substation`.
  - A wind farm outline keeps its card and true area. Its turbines are points of group `wind`.
  - The recipe is `cookbook/recipes/power-sites-2026-10-v1.yaml`.
- Both archives come from release `2026-10-21.0`. The attribution is © OpenStreetMap contributors, Overture Maps Foundation, under licence ODbL-1.0. Both answer 206 with CORS for `http://localhost:5173`. The run record is in `energy/README.md` in naturewatch-analysis.
- The user chose on 30 November 2026 to draw the sites to zoom 9 as 2 px radius dots in their group's colour, with no outline. A merged dot takes the colour of the dirtiest group among its sites. `energy/preview.html` draws them this way, with a palette of ten group colours, and draws polygons from zoom 10 as a fill of 0.45 with a group-coloured line.
- Roads is the pattern for the raster. It uses `sharePaint` with `minOpacity`, `solidZoom` 11, and `solidClasses` of one colour with an opacity per value. `MapComponent.vue` adds raster and vector sources per catalog layer. `src/places/usePlaceBoundaries.ts` handles clicks on the place archives.
- Colours already in use: Built `#070707` / `#ececec`, Roads `#2f2f2f` / `#f0f0f0`, pink (Tree loss), red-orange (Fire), orange (Crops), teal-grey (Dams), and green (Tree height).
- The map turns the Mapbox attribution control off, so the info card holds the attribution.

## Do this

1. **Catalog.** Add `energy` after `roads` in `layers.json`. It is titled Energy, in the threats group, published, and a small button. Its icon is Lucide `Zap`, mapped in `src/icons/layerIcon.ts`. Its years are `[2025]`, `snapshot`, as Roads. The tooltip and the info subtitle name release `2026-10-21.0`. The source is Overture Maps base, infrastructure, with its link.
   - `tiles` is the power-lines raster: `tileSize` 512, `maxzoom` 11, nearest resampling, and a `sharePaint` in one hue. It has `solidZoom` 11 and `solidClasses` for 4, 8, 12 and 16, darker for higher voltage, with a satellite variant. Tune `minOpacity` in the browser at zooms 2–6 over the Karoo and Gironde.
   - A `corrections` block with the actions `remove` and `add` and no values, as every published threat layer has one. The user chose this on 2 December 2026.
   - Add an optional `tiles.features` block to the schema and the types for a vector archive drawn with the raster. It holds `url`, `sourceLayer`, `pointMaxZoom`, `groupProperty`, the group colours with labels in dirtiest-first order, and the card fields with their plain labels. Keep it general enough for Water and Oil and Gas, which will pair a raster network with vector facilities. Do not build anything they need beyond that.
2. **Map.** While Energy is on, draw the raster as Roads is drawn. Above it, draw the sites:
   - To `pointMaxZoom`, 2 px dots with no outline. A merged dot takes the dirtiest group present among its `w_<group>` properties.
   - From the next zoom, polygons as a group-coloured fill and line, and points as small circles in the group colour.

   The opacity slider, the timeline, the basemap switch, and turning the layer off apply to every part. Other layers draw exactly as now.
3. **Colours.** Before fixing them, show me in the browser, on the monochrome and the satellite basemap:
   - two hues for the lines, both distinguishable from Roads and Built;
   - the `energy/preview.html` site palette and one alternative that moves coal off near-black.

   Show them at zoom 2, zoom 6 over Gironde, zoom 11 near De Aar, and zoom 12 over a North Sea wind farm. Put the chosen colours in the catalog.
4. **Feature card.** From `pointMaxZoom` + 1, a click or tap on a site opens a small card at the click, in the Landscape/Measure panel style.
   - Title: the name, or the group's label when there is no name.
   - Rows: the group, then operator, source, method, output, voltage, start date, and area in ha. Hide a row without a value.
   - An OpenStreetMap link built from `osm_id`.
   - The site wins over a place under it, so the place is not selected. A click elsewhere, a map move, or turning Energy off closes the card. It stays inside the viewport on a narrow screen.
   - While measuring or editing a boundary, a click places a point as now and opens no card.
5. **Info card.** Write it in the style of Roads. Cover what the line shades mean, the voltage classes at zoom 11, that buried and underwater lines are left out, and that sites are dots to zoom 9 and shapes after. Include a legend of the site colours, that a site can be clicked from zoom 10, the release, and the attribution with the ODbL link.
6. **Tests.** In the catalog vitest suite, cover both URLs, the tile settings, the line paint, the `features` block (group order, colours, card fields), and the unchanged Roads, Crops and Built paint. Put the dot-colour expression and the card rows in small functions with their own tests.
7. **Docs.**
   - `docs/user/data.md`: an Energy entry after Roads, the same shape as Roads' entry.
   - `docs/blueprint.md`: add the infrastructure seed and the `power-lines` and `power-sites` sprout prefixes to the bucket row, and the two archives to the tiles row and the PMTiles paragraph. Add one sentence on how the client draws Energy and its `features` block. Do not copy the pipeline procedure.
   - `docs/user/using-the-map.md`: one line that a site click opens its card, if the file lists map clicks.
8. **Browser check.** Use the `browser-check` skill, wide and narrow:
   - zoom 2;
   - the Karoo and Gironde at zoom 6;
   - De Aar at zoom 11 and 13;
   - a North Sea wind farm at zoom 12;
   - an ocean area that stays clear;
   - the timeline at 2024 (Energy hidden) and 2025;
   - both basemaps;
   - the info card, and a site card, including one inside a park.

   Look once in Safari on Mac.

9. **Kind filter and click target.** Added on 2 December 2026, after the user looked at the map.
   - The settings card gets **Kinds**: one toggle per site colour, so other, storage and substations are one toggle. The toggles come from `tiles.features.groups`.
   - A kind that is off is hidden. A merged dot stays while it holds a kind that is on, in the colour of the dirtiest kind that is on, read from its `w_<group>` weights. Power lines are not filtered.
   - The choice lasts for the session. A site card closes when its kind is turned off.
   - From zoom 10, site points grow from 4 px to 7 px radius at zoom 14. A click within 6 px of a site opens its card.
   - The OpenStreetMap link on the card is as small as a place's source line.

## Do not

- Do not change the archives, the recipes or the encodings. If the paint cannot work with them, stop and ask.
- Do not build the heatmap, sized dots or grid from the parcel's Deferred section.
- Do not change how Roads, Crops, Built or any other layer looks.
- Do not register the sprouts in `sprouts` or add a place stat.
- Do not open a pull request from `develop` into `main`.

## Done when

- Energy turns on in the threats group. It draws power lines as a share below zoom 11 and by voltage at zoom 11, and sites as coloured dots to zoom 9 and shapes from zoom 10. The ocean stays clear.
- A click on a site from zoom 10 opens its card, which wins over a place under it.
- Site kinds turn on and off from the settings card, and merged dots keep the colours of the kinds that are on.
- The colours are the ones I picked from the comparison.
- The info card and the user doc name release `2026-10-21.0` and the attribution.
- Roads, Crops and Built look the same as before.
- The catalog vitest suite, `npm run type-check` and `npm run lint` pass.
- One pull request into `develop`, with the wide and narrow screenshots. Report its address and the required checks. Claude does not merge it.

## How to work

Branch `feat/task-04-energy-on-the-map` from `develop`. Ask when you are not 90% sure. Do this task only. Run the catalog vitest suite before the pull request. Do not commit secrets. Do not add AI or tool attribution.
