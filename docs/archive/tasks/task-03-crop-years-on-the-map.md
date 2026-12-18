# Task 03 — Crop years on the map, timeline from 2015

Parcel: [Crop Years](../../parcels/crop-years.md).

Repository: naturewatch-app. Tasks 01 and 02 have merged, and so has the Dam Years branch that edited `layers.json`.

## Goal

With Crops on, the timeline shows the corrected cropland of the chosen year, from 2015 to 2024. The timeline starts at 2015, and Treeloss, Mines, Oil and gas, and Dams list 2015 too.

## Facts already stored

- **Archives.** `gs://nature-watch-tiles/cropland/<year>/v4/cropland.pmtiles` for every year from 2015 to 2024, 3.23–3.32 GB each, zooms 0–11, 512 px, the same share values and shades as v3. Each answers a range request with 206 and `Cache-Control: public, max-age=31536000, immutable`. The approved crop corrections of the task 01 snapshot are cleared in all ten.
- **Counts.** Cropland pixels grow from 20.08 billion in 2015 to 21.20 billion in 2024, 0.15–1.01% a year. `compare_years.py` flagged no year and no 10° tile (`tiles/README.md` in naturewatch-analysis).
- **Catalog.** `cropland` reads `cropland/2024/v3/cropland.pmtiles`, lists `[2024]` as a `snapshot`, has the tooltip `2024`, and source version `v3`. `timeline.minYear` is 2016. Treeloss, Fire, Mines, Oil and gas and Dams list 2016–2025.
- **Year in the address.** `getLayerUrl` in `MapComponent.vue` appends `tiles.query` to `tiles.url` with `{year}` filled. `isPmtilesUrl` tests the result, so a `.pmtiles` address can be split the same way. No code change is needed.
- **2015 elsewhere.** Treeloss tiles take any `end_year`. Mines, Oil and gas and Dams filter their features by year in the client. Fire has no 2015 export, so it is not drawn in 2015. Built, Transport and Energy are snapshots from 2023 or 2025 and stay off before then, as today.
- **Deployed readers of v3.** Only the develop app. `main` (naturewatch-demo) has no Crops layer.
- **Chrome reads one archive one range request at a time** (`tiles/README.md`, task 09b). Each year is its own archive, so each year has its own queue.

## Do this

1. **Catalog.** In `layers.json`:
   - `cropland`: `tiles.url` `https://storage.googleapis.com/nature-watch-tiles/cropland/`, `tiles.query` `{year}/v4/cropland.pmtiles`. Years 2015–2024, meaning `annual`, so 2025 still shows 2024. Source version `v4`. Drop the `2024` tooltip: the year is on the timeline, as for Fire and Treeloss.
   - New About text: cropland of the timeline year from 2015 to 2024, Khan et al. 2026; land that an approved correction says is not cropland is clear in every year the correction covers; corrections approved after the tiles were built show after the next update. Keep the shades list, and the limits (no crop type or yield, zoom 11 enlarged). Remove the sentence about years before 2024.
   - `timeline.minYear` 2015. Add 2015 to Treeloss, Mines, Oil and gas and Dams. Change "The timeline starts in 2016" in the Mines and Oil and gas About text to 2015.
2. **Tests.** Update the cropland catalog test, the `rasterSource` example, and the corrections form tests whose default year depends on Crops being 2024 only. Add a check that each Crops year resolves to its own v4 address, and 2025 to 2024's.
3. **Docs.**
   - `docs/blueprint.md`: the bucket row and the cropland paragraphs name the v4 address pattern and its ten years; v3 is "no longer read by the app". The Dates rule no longer uses Crops as its example of a missing earlier year.
   - `docs/database/design.md`: only where it names the cropland tiles or their year. If nothing there does, leave it and say so in the pull request.
   - `docs/user/using-the-map.md`: the timeline starts at 2015; the Crops row and the fallback examples; Fire is the layer with no 2015; Mines and Oil and gas say "before 2015".
   - `docs/user/data.md`: the Crops tile address, Year and corrections; 2015–2025 for Treeloss, Mines, Oil and gas and Dams.
4. **Run** the catalog suite, `npm run type-check` and `npm run lint`.
5. **Browser check** of `/` with Crops on, at the wide and narrow sizes: 2015, 2020 and 2024 over Mato Grosso and over a Gonarezhou correction at zoom 8–11, on both basemaps; 2025 shows 2024; Fire is off in 2015. Then **measure Play** from 2015 to 2024 at one zoom 6 and one zoom 10 view: bytes and range requests per year, from the network log, and how long each year waits for its tiles. Write the numbers in the pull request.
6. **After the pull request merges and develop deploys:** check the deployed app reads v4, then ask the user before deleting `gs://nature-watch-tiles/cropland/2024/v3/cropland.pmtiles`. Record the deletion in the blueprint on the task 04 branch.

## Do not

- Do not change the tiles, the snapshot or any analysis file. A new snapshot is task 04.
- Do not change how corrections are offered for Crops, including `add`.
- Do not add year-by-year crop figures to place profiles. They belong to the Stats Ledger.
- Do not make a Fire 2015 export.
- Do not prefetch the next year's archive. If Play is slow, write the measurement in the parcel's Deferred section.
- No production deploy.

## Done when

- With Crops on, every timeline year from 2015 to 2024 requests that year's v4 archive, and 2025 requests 2024's.
- The timeline starts at 2015, and Treeloss, Mines, Oil and gas and Dams draw in 2015.
- The About texts and docs say the same, each fact once.
- The catalog suite, type-check and lint pass. The browser check and the Play measurement are in the pull request.

Deleting v3 follows the merge, as in step 6, and is not part of this list.

## How to work

Follow `CLAUDE.md` and the task skill, on branch `feat/task-03-crop-years-on-the-map` from `develop`, with one pull request into `develop`. Serve the preview on port 5173 so the tile bucket allows it.
