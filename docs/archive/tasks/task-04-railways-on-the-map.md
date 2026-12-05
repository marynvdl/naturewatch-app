# Task 04 — Railways on the map

Parcel: [Transport](../parcels/transport.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-app. Start from `develop`. Task 03 is merged in both repos (analysis #55, app #509), and the archive is published.

## Goal

The Roads layer is retitled Transport and draws the railways archive above the roads archive. Rail reads apart from roads on both basemaps, and working lines read apart from disused and abandoned ones at every zoom. The info card names the release and the attribution.

## Facts already stored

- **Railways archive.** `https://storage.googleapis.com/nature-watch-tiles/railways/2026-10/v1/railways.pmtiles`. 512 px palette PNGs, zooms 0–11, index 0 transparent. It answers 206 with CORS for `http://localhost:5173`.
  - At every zoom, red = status × 16 + shade. Status 1 is abandoned, 2 disused, 3 working: the highest under the pixel. Shade k is 1–8, with k = max(1, round(√(share / 0.1) × 8)), where share is the fraction of the pixel's sprout cells that are rail. At zoom 11 the shade is 8.
  - So the values are 17–24 (abandoned), 33–40 (disused) and 49–56 (working). At zoom 11 they are 24, 40 and 56.
  - The shade is linear in k, not the Roads `(k / steps)² × 255`, so `sharePaint` cannot read it.
  - The recipe is `cookbook/recipes/railways-2026-10-v1.yaml` in naturewatch-analysis, and the run record is `railways/README.md` there.
- **The rail kept.** Main lines only: standard and narrow gauge. Light rail, subway, tram, monorail and funicular are left out. Tunnel parts are left out. Lines under construction count as working. Abandoned lines are kept because their embankments still cut habitat, and disused lines because their track is in place.
- The release is `2026-10-21.0`. The attribution is © OpenStreetMap contributors, Overture Maps Foundation, licence ODbL-1.0, as Roads.
- **Roads layer.** Catalog id `roads`. It is drawn by `sharePaint` (`#2f2f2f` on monochrome, `#f0f0f0` on satellite, `minOpacity` 0.05, `solidClasses` for level and surface at zoom 11). Its corrections ask for a road level and surface. Corrections and the catalog use the id, so the retitle keeps them working. The map store keys layers by title, and no state is saved by title.
- `MapComponent.vue` adds one raster source per layer, `<title><year>`, with a `-solid` companion layer from `solidZoom`. `rasterMapIds` lists the ids that the opacity slider, the timeline and removal act on. `src/catalog/rasterColor.ts` holds `shareRasterPaint` and `classRasterPaint`.
- Colours already in use: Built `#070707` / `#ececec`, Roads `#2f2f2f` / `#f0f0f0`, Energy lines `#7a4a1e` / `#e8cfa8`, pink (Tree loss), red-orange (Fire), orange (Crops), teal-grey (Dams), and green (Tree height). The parcel asks for rail in the Roads paint family, told apart by shade, with no new hue.

## Do this

1. **Catalog.** In `layers.json`, retitle `roads` Transport and keep its id, icon, years, corrections and Roads paint. Add an optional `tiles.overlays` list to the schema and the types: a raster archive drawn above the layer's own raster, with `url`, `maxzoom`, `tileSize`, `resampling` and a `statusPaint`. `statusPaint` holds `steps`, `minOpacity`, and one entry per status with its value, label, colour, satellite colour and opacity. Add the railways archive as the one overlay of `roads`. Do not build anything an overlay does not need now.
2. **Paint.** Add a `statusRasterPaint` to `rasterColor.ts`. For each status and shade value, it gives the status colour at an opacity that rises from `minOpacity` to the status opacity along √(k / steps). Everything else stays clear. One Mapbox layer covers every zoom, since zoom 11 is shade 8.
3. **Map.** While Transport is on, draw the overlay as a second source and layer above the roads raster, below lines and labels as now. The opacity slider, the timeline (2024 hides the whole layer), the basemap switch and turning the layer off apply to both. Other layers draw exactly as now.
4. **Colours.** Before fixing them, show me in the browser on both basemaps at least two options in the Roads family: for example rail in black and white above the charcoal roads, and rail darker than roads with disused and abandoned fainter. Show them at zoom 4 over southern Africa, zoom 8 over Gauteng, zoom 11 over Johannesburg, and zoom 8 over the Trans-Gabon. If no option without a new hue reads apart from roads, stop and ask. Put the chosen colours in the catalog.
5. **Info card.** Rewrite the Roads card as Transport in the same style. Cover roads as now, then rail: main lines only, what the rail shades mean, that disused and abandoned lines are fainter at every zoom, that tunnels, trams, subways and light rail are left out, the release, and the attribution with the ODbL link.
6. **Tests.** In the catalog vitest suite, cover the retitle and unchanged id, the overlay URL and tile settings, the status paint (values 17–24, 33–40, 49–56, clear elsewhere, opacity order), and the unchanged Roads, Crops, Built and Energy paint.
7. **Docs.**
   - `docs/user/data.md`: retitle the Roads entry Transport and add the rail source, tile address and encoding in the same shape.
   - `docs/user/using-the-map.md`: Roads becomes Transport in the layer and corrections lists. The corrections line stays about roads.
   - `docs/blueprint.md`: add the railways seed and sprout prefixes to the bucket row, the archive to the tiles row, and one sentence on `tiles.overlays` and the status paint to the PMTiles paragraph. Do not copy the pipeline procedure.
8. **Browser check.** Use the `browser-check` skill, wide and narrow: zoom 2, the four views of step 4, an ocean area that stays clear, the timeline at 2024 and 2025, both basemaps, the opacity slider, and the info card.

## Do not

- Do not change the archives, the recipe or the encoding. If the paint cannot work with them, stop and ask.
- Do not change how Roads, Crops, Built, Energy or any other layer looks.
- Do not add rail corrections, a rail filter, a click card or a place stat. Write any need for them in the parcel's Deferred section.
- Do not register the sprout in `sprouts`.
- Do not open a pull request from `develop` into `main`.

## Done when

- Transport turns on in the threats group and draws roads and railways, told apart, in the colours I picked. Disused and abandoned lines read apart from working ones. The ocean stays clear.
- The opacity slider, the timeline and the basemap switch act on both archives.
- The info card and the user doc name release `2026-10-21.0` and the attribution.
- Roads paint and the other layers look the same as before. Roads corrections still work under the new title.
- The catalog vitest suite, `npm run type-check` and `npm run lint` pass.
- One pull request into `develop`, with the wide and narrow screenshots. Report its address and the required checks. Claude does not merge it.

## How to work

Branch `feat/task-04-railways-on-the-map` from `develop`. Serve the preview on `localhost:5173`. Ask when you are not 90% sure. Do this task only. Run the catalog vitest suite before the pull request. Do not commit secrets. Do not add AI or tool attribution.
