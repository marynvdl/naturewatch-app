# Task 04 — Water on the map

Parcel: [Water](../parcels/water.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-app. Start from `develop`. Task 03c is merged (analysis #52, app #504), and `water/2026-10/v3/water.pmtiles` is published.

## Goal

Replace the Dams layer with a Water layer in the threats group. It draws dams, the reservoirs behind them, and canals, weirs, water pipelines and wastewater ponds from one vector archive. From zoom 10 a click on any of them opens its card. A person can turn each kind on and off. An admin's correction on Water names the kind it is about. The layer names its sources, releases and attribution.

## Facts already stored

- **Archive.** `https://storage.googleapis.com/nature-watch-tiles/water/2026-10/v3/water.pmtiles`, one vector MVT archive, zooms 2–13. It answers 206 with CORS for `http://localhost:5173` and the immutable cache header. The recipes are `cookbook/recipes/dams-2026-10-v3.yaml` and `water-works-2026-10-v1.yaml` in naturewatch-analysis, and the run record is `water/README.md` there. There is no raster: Water is vector only.
- **Layer `dams`.**
  - To zoom 9, each dam is a point carrying `source` (`gdw` or `osm`) and sometimes `name`. Global Dam Watch dots show from zoom 2, OpenStreetMap dots from zoom 7. Dots do not merge and carry no `w_<group>` weights.
  - From zoom 10, a dam is its shape: an OpenStreetMap wall as a line or a polygon, or a Global Dam Watch point where no wall or reservoir carries its card. The card fields are those listed below.
  - An OpenStreetMap wall matched to a Global Dam Watch dam carries only `source: osm` and `gdw_id`. Its card is on the Global Dam Watch reservoir or wall with the same `gdw_id`.
- **Layer `reservoirs`.** Polygons at every zoom with `source` and `area_km2`; from zoom 10 the full card. A Global Dam Watch reservoir carries its dam's card, with the OpenStreetMap name where it has none of its own.
- **Layer `works`.** Lines and wastewater ponds from zoom 6 with `kind` (`canal`, `weir`, `pipeline`, `wastewater`); from zoom 10 also `name`, `operator`, `usage`, `location` and `osm_id`.
- **Card fields of dams and reservoirs:** `name`, `alt_name`, `reservoir`, `river`, `country`, `year`, `start_date`, `height_m`, `length_m`, `area_km2`, `capacity_mcm`, `power_mw`, `main_use`, `operator`, `source`, `gdw_id` and `osm_id` (`n`, `w` or `r` and the number). A row is missing where neither source records it.
- **Sources.** Global Dam Watch v1.0 (Lehner et al. 2024, doi:10.1038/s41597-024-03752-9), CC BY 4.0. Overture Maps release `2026-10-21.0`, base infrastructure and water themes, from OpenStreetMap: © OpenStreetMap contributors, Overture Maps Foundation, ODbL-1.0.
- **Energy is the pattern.** Its `tiles.features` block (`src/catalog/featureLayers.ts`, `useFeatureCard.ts`, `FeatureCard.vue`, the Kinds toggles in `DrawerComponent.vue`) draws one source layer of a vector archive above a raster, as dots then fills and points. It has no line part.
- **The Dams entry** is a `circle` layer on the Mapbox tileset `nature-watch.dam-test-tiles`. It is the only layer of type `circle`, and the only one using the Lucide `Bridge` icon. `layer_corrections` holds no row for `dams`, only `cropland`.
- **Corrections.** On 4 December 2026 the user chose that a Water correction asks for the kind, on Remove and on Add, so "this is a natural lake" removes only reservoir and the ledger knows which sprout a correction is for. The kinds are the sprout values: `dams` 1 reservoir, 2 dam; `water-works` 1 canal, 2 weir, 3 pipeline, 4 wastewater. Today the catalog asks values only on add and reclassify, and `layer_corrections_remove_no_value` forbids a value on remove.
- Colours in use: Energy hydro `#1f4e79` and wind `#4a86c5`, Built, Roads, pink (Tree loss), red-orange (Fire), orange (Crops), green (Tree height). The parcel asks for blues, few hues by shade, no outlines, told apart from Energy's blues where they show together. `water/preview.html` in naturewatch-analysis is a first try: reservoirs `#08519c` / `#4292c6` by source, canals `#00bcd4`, weirs white, pipelines `#7b61ff`, wastewater `#8d6e63`, dams yellow.

## Do this

1. **Catalog.** Remove the `dams` entry. Add `water` after `energy`, titled Water, in the threats group, published, a small button. Icon Lucide `Waves`, mapped in `src/icons/layerIcon.ts`; drop the `Bridge` mapping. Years `[2025]`, `snapshot`, as Energy. The tooltip and info subtitle name Global Dam Watch v1.0 and Overture `2026-10-21.0`. Two sources, Global Dam Watch and Overture Maps base, with their links.
   - Generalise `tiles.features` to a list of parts, each one source layer of a vector archive with its own groups and card. Energy becomes a one-part list and looks and behaves exactly as now. Add a `vector` tile type for a layer with no raster, so Water is only its parts. Water has three parts: `dams` (one group, Dam), `reservoirs` (one group, Reservoir) and `works` (groups Canal, Weir, Water pipeline and Wastewater pond, by `kind`). A part with a single group needs no `groupProperty`.
   - Each part names the zooms where it is dots and where it is shapes: `dams` dots to 9, `reservoirs` shapes at every zoom, `works` shapes from 6. Cards from zoom 10 in every part.
   - A card row may carry a `unit` (m, km², million m³, MW) and a map of value labels (`gdw` → Global Dam Watch, `osm` → OpenStreetMap). Keep the existing `group` and `area` formats.
   - Update `layers.schema.json` and `types.ts` to match. Remove the `circle` tile type and its map code, since nothing else uses it.
2. **Map.** While Water is on, draw reservoirs and ponds as fills, walls, canals, weirs and pipelines as lines, and dam points as dots and circles, from the parts' zoom ranges. Add a line part to `featureLayers.ts` with a width that grows with zoom, and no outlines anywhere. A dot without `w_<group>` weights takes its own group's colour. Draw dams above works above reservoirs. The opacity slider, the timeline, the basemap switch and turning the layer off apply to every part. Other layers draw exactly as now.
3. **Colours.** Before fixing them, show me in the browser, on the monochrome and the satellite basemap, the `water/preview.html` palette and one alternative in shades of blue with the dams in a contrasting colour. Show them at zoom 2, Gariep and the Orange River canals at zoom 6 and 11, Kruger near Makhohlola Dam at zoom 13, and the Netherlands at zoom 9 with Energy on. Put the chosen colours in the catalog.
4. **Feature card.** As Energy's, from zoom 10, at the click, in the Landscape/Measure panel style.
   - Dams and reservoirs: title the name, else the kind. Rows: kind, other name, reservoir, river, country, year built, start date, height, length, area, capacity, power, main use, operator, and source. Hide empty rows and rows that repeat an earlier value. The OpenStreetMap link where `osm_id` is set.
   - A click on a wall that carries only `gdw_id` opens the card of the Global Dam Watch feature with the same `gdw_id` among the loaded tiles, and nothing when none is loaded.
   - Works: title the name, else the kind. Rows: kind, operator, usage, location. The OpenStreetMap link.
   - The rules of Energy's card stand: a feature wins over a place under it; a click elsewhere, a map move or turning Water off closes it; it stays inside a narrow screen; while measuring or editing a boundary a click opens no card.
5. **Kinds filter.** The settings card's **Kinds** lists Dams, Reservoirs, Canals, Weirs, Water pipelines and Wastewater ponds, from the parts' groups. A kind that is off is hidden, and its open card closes.
6. **Corrections.** Water's `corrections` block has the actions `remove` and `add`, and one value **Kind** with the options Reservoir, Dam, Canal, Weir, Water pipeline and Wastewater pond. Store it as `{"kind": "<option>"}`, naming the sprout through the option, for example `{"kind": "dams:reservoir"}`; pick the exact form when writing the code. Let a catalog value name the actions that ask for it, defaulting to add and reclassify as today, so Roads and Crops are unchanged. The correction form asks for Kind on both actions for Water.
   - Add a migration that replaces `layer_corrections_remove_no_value` with a check that a remove's value, when present, is an object, and updates the column comment. Run it on the local stack and test a Water remove and add there. Ask before pushing it to the hosted database.
   - The admin review queue shows the kind of a remove as it shows an add's values.
7. **Info card.** In the style of Energy: what dams, reservoirs and each kind of work are; that dams are dots to zoom 9 (Global Dam Watch from zoom 2, OpenStreetMap from zoom 7) and shapes after; that natural lakes a dam controls, such as Lake Victoria, are not reservoirs; that ditches, drains and untagged pipelines are left out; a legend of the colours; that a feature can be clicked from zoom 10; both releases; and both attributions with their licence links.
8. **Tests.** In the catalog vitest suite, cover the archive URL, the three parts with their zooms, groups, colours and card rows, the unit and value-label formats, the wall-to-`gdw_id` lookup, the correction value on remove for Water and its absence for Roads and Crops, that `dams` and the `circle` type are gone, and that Energy's catalog block and paint are unchanged. Add a test for the correction form and for the migration's check as the corrections tests do.
9. **Docs.**
   - `docs/user/data.md`: a Water entry in place of Dams, the same shape as Energy's.
   - `docs/user/using-the-map.md`: Water in place of Dams in the layer list, the table and the corrections paragraph; that a correction on Water asks for the kind; one line that a Water feature click opens its card.
   - `docs/blueprint.md`: drop the Mapbox dams tileset from section 1; add the water seeds and the `dams` and `water-works` sprout prefixes to the bucket row and the archive to the tiles row; one sentence in the PMTiles paragraph on how the client draws Water's parts; the remove value in the corrections description. Do not copy the pipeline procedure.
10. **Browser check.** With the `browser-check` skill, wide and narrow: zoom 2; Gariep at 6, 10 and 13; Kruger at 13 with Makhohlola Dam's card; Nam Theun 2 at 10; Lake Victoria at 6, which shows no reservoir; Dutch canals at 9; an ocean area; the timeline at 2024 (Water hidden) and 2025; both basemaps; Energy and Water together; the Kinds toggles; the info card; a reservoir, a wall, a canal and a pond card, one inside a park; and a Water correction on the local stack. Look once in Safari on Mac.

## Do not

- Do not change the archive, the recipes or the sprouts. If the paint cannot work with them, stop and ask.
- Do not change how Energy or any other layer looks or behaves.
- Do not register the sprouts in `sprouts`, add a place stat, or build anything in the parcel's Deferred section.
- Do not push the migration to the hosted database without asking.
- Do not open a pull request from `develop` into `main`.

## Done when

- Water turns on in the threats group, and Dams and its Mapbox tileset are gone from the catalog and the map.
- Dams, reservoirs and works draw at their zooms, in the colours the user picked. Lake Victoria shows no reservoir. The ocean stays clear.
- A click from zoom 10 opens the card of a dam, reservoir or work, including a matched wall, and wins over a place under it.
- Each kind turns on and off from the settings card.
- A Water correction records its kind on Remove and Add; Roads and Crops corrections are unchanged. The migration is on the local stack, and on the hosted database once approved.
- The info card and the user docs name both releases and attributions.
- Energy, Roads, Crops and Built look the same as before.
- The catalog vitest suite, `npm run type-check`, `npm run lint` and the corrections tests pass.
- One pull request into `develop` with the wide and narrow screenshots. Report its address and the required checks. Claude does not merge it.

## How to work

Branch `feat/task-04-water-on-the-map` from `develop`. Ask when you are not 90% sure. Do this task only. Run the catalog vitest suite before the pull request. Do not commit secrets. Do not add AI or tool attribution.
