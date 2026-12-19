# Task 03 — Ledger sample

Parcel: [Stats Ledger](../../parcels/stats-ledger.md).

Repository: naturewatch-analysis. naturewatch-app holds this file and the parcel.

## Goal

On the laptop, the ledger is built and checked over three windows and South Africa's cropland: tally cells for every column, covers for the places in the windows, and the rim pass. The cropland numbers match the 22 October 2026 run, and every other column matches a full-resolution count. The cell size is settled, and the expected global cost of tallies, covers and the first run is written down for approval.

## Facts already stored

- **The 22 October 2026 run** (`stats/README.md`) counted cropland 2024 for 941 South Africa places, from sprout `cropland-2024-v1` (`cropland-2024-zaf.tif`) with method `area-weighted-spheroid-v1`. App task 07 copied it as 2,823 `place_stats` rows (`crops_area`, `crops_percent`, `valid_coverage`) on each place's version 1 boundary. `stats/cropland.py` holds the area-weighted count and its two checks (polygon intersection within 0.01 km², pixel centre within 1%).
- **The sprouts** are on the 0.00025° grid (origin 180° W, 90° N), as one COG per 10° block behind a VRT. Cropland 2015–2024 is `sprouts/cropland/<year>/v2/` (values 0, 1, nodata 255). The approved corrections snapshot is `corrections/cropland/2026-12-16/corrections.geojson`, named in the `-v4` recipes. Buildings is `sprouts/buildings/2023/v2/`: band `share` (value ÷ 250, nodata 255). The threat sprouts have no nodata:
  - roads `level` 1–4;
  - railways `status` 1–3;
  - power lines `voltage` 1–4;
  - power sites `source` 1–10;
  - water works `kind` 1–4;
  - dams v3 `kind` 1–2;
  - mines `sources` (bits);
  - pipelines `sources` (bits);
  - oil and gas sites `kind` 1–11.
- **Hansen** is the seed `seeds/hansen/gfc/2025-v1.13/`: `lossyear` (1–25 for 2001–2025, 280 tiles, absent tiles read as 0) and `treecover2000` (504 tiles), on the same grid. It uses LZW and strips one row high. Loss counts where `treecover2000` ≥ 10% (`cookbook/recipes/hansen-gfc-2025-v1.yaml`).
- **Boundaries.** The run applies the vertex cap from the latest `vertex_count` finding. `supabase/check_boundaries.py` in naturewatch-app holds the cap. About 230 of 52,000 current boundaries had over 100,000 vertices on 26 November 2026. Wayfinding cut boundaries into 1° pieces before counting.
- **The bucket** is `EU` multi-region. Reading it on the laptop is internet egress.

## Choices made with the user (19 December 2026)

- **Windows:**
  - southern Kruger, with 22 October places, cropland, roads, power and mines;
  - Selous / Nyerere in Tanzania, with tree loss, the Julius Nyerere dam and roads, at 37.5–38.5° E and 7.5–10.5° S so it crosses the 10° S block edge;
  - the Niger Delta, with oil and gas sites, pipelines and buildings.
  
  Kruger and the Niger Delta are 1° × 1°. Tanzania is 1° × 3°, chosen on 19 December 2026 because no 1° window with these places reaches a 10° edge.
- **The cropland check** recounts all 941 places for 2024. The South Africa cropland is small.
- **Bands.** Every threat sprout has one band per kind: roads by `level` (not surface), railways by status, power lines by voltage, power sites by source, water works and dams by kind, and oil and gas sites by kind. Mines and pipelines each have one "any" band. No band splits by first year or by source bit. Cropland has `valid` and `crops` for each year 2015–2024. Buildings has `valid` and `built` (Σ share × pixel area). Hansen has one band per loss year 2001–2025 at ≥ 10% cover. Every band is in km².
- **Cell sizes compared:** 0.01°, 0.02° and 0.05°.

## Do this

### naturewatch-analysis

1. **The code**, in `stats/ledger.py` with `stats/test_ledger.py`, reading the recipes for paths, bands and values:
   - `tally`: for a window and a cell size, write one multi-band COG per sprout and year. A cell's band is Σ (pixel spheroid area × the pixel's value for that band), summed in float64. The cells line up with the sprout grid.
   - `cover`: for a boundary, cut into 1° pieces, list the cells fully inside it (interior) and the cells it crosses (rim), as Parquet with the boundary id and version.
   - `count`: a stat is the interior sum from the tallies plus the rim cells counted at full resolution with `area-weighted-spheroid-v1`, reusing the formula in `stats/cropland.py`.
   - The reverse index, from a cell to the boundaries whose cover touches it, built from the covers.
   - Cropland can be counted with or without the corrections snapshot. With it, a `remove` correction clears cropland as the tiles do.
2. **Tests** on synthetic pixels and shapes:
   - interior + rim equals a direct full-resolution count;
   - a boundary on cell edges has no rim;
   - a hole and a multipart shape;
   - a cell across a 10° block edge;
   - a missing Hansen `lossyear` tile reads as 0.
3. **The cropland check.** For all 941 places, read the boundary version each stored row was counted on, from the hosted database, read-only. Count cropland 2024 with the ledger from `cropland-2024-v2`, first without the corrections and then with them.
   - Without corrections, `crops_area` and the valid area must match the stored rows within 0.01 km² or 0.001%, whichever is larger. If a place differs, find out whether v1 and v2 differ in its pixels before changing any code.
   - With corrections, list the places that change and by how much.
4. **The windows.** For each window, build the tallies at each cell size for every column. Then count each place whose current boundary is eligible and lies at least partly in the window. Clip a place that reaches outside the window to it, for this check only. Check every column against a direct full-resolution count of the same shape, within the same tolerance. Record the windows' bounds and the places counted.
5. **The cell size.** For each size, record:
   - the tally bytes a window, and the global bytes, scaled by land area;
   - the rim pixels read for each place, as a median and a maximum;
   - the time for covers and counts;
   - whether float32 storage keeps the tolerance.
   
   Recommend one size.
6. **The global cost.** Write the expected cost of each piece, with the reads, compute, writes and storage a month, scaled from the windows:
   - the tally COGs on Batch (task 04);
   - the covers and reverse index for every eligible boundary under the cap;
   - the first ledger run (task 05).
   
   The 32 CPU and 8 external address quotas limit the plan. Record everything in a "Ledger sample" section of `stats/README.md`, and mark the 22 October section as the cropland v1 run.
7. **Stop for approval** of the cell size and the global cost.

### naturewatch-app

8. **The parcel.** Link the task 03 line to this file. When the task is done, set the cell size in the Design and close that open question.

## Cost

The laptop reads only the three windows (every sprout, cropland for ten years, and Hansen rows across the 10° tile) and the South Africa cropland 2024. That is about 2 GiB of egress, under $0.50. Approving this file approves it. The boundary reads are read-only queries. Nothing is written to the bucket or the database.

## Do not

- Do not run anything on Batch or write to the bucket. Task 04 writes the tallies.
- Do not write to the hosted database or register stats, sprouts or the method. Task 05 does that.
- Do not count heavy boundaries over the vertex cap.
- Do not read through Earth Engine.
- Do not change `stats/cropland.py`'s behaviour. The ledger may import from it.

## Done when

- `stats/test_ledger.py` passes.
- The 941-place cropland check and the window checks pass, or each difference is explained in the README.
- The cell size, the measurements and the expected global cost are in `stats/README.md`.
- The user has approved the cell size and the cost, and the parcel records the cell size.

## How to work

Follow `CLAUDE.md` in each repo. In naturewatch-analysis, branch `data/task-03-ledger-sample` from `main`, with one pull request into `main`. Here, branch `data/task-03-ledger-sample` from `develop`, with one pull request into `develop`. Each links the other. Run the pytest folders separately. Keep downloaded windows and tallies in a gitignored folder.
