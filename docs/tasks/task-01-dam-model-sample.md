# Task 01 — Dam model and free year sources: sample

Parcel: [Dam Years](../parcels/dam-years.md).

Repository: naturewatch-analysis. Start from `main`. This is the first task in the parcel.

## Goal

On the laptop, try out the parcel's dam model on the Kruger, Orange and Laos windows and on all of South Africa:
- one `dam_id` per dam, reservoir first;
- one point per dam;
- a full or partial barrier;
- years and properties from the free sources.

Count what each source adds. Price Global Surface Water and the AI search. Then the user chooses the card properties and the barrier rule. Write the global cost of task 02 and stop for approval. There is no Batch job and no write to either bucket.

## Facts already stored

- **The v3 dams.** The rules are in `water/rules.py` and `cookbook/recipes/dams-2026-10-v3.yaml`. Window features are in `data/water/features/dams-<window>.parquet`, with `DAM_COLUMNS` (`kind`, `source`, `gdw_id`, `name`, `year`, `start_date`, `osm_id` and the rest) and `shown` (where a Global Dam Watch card is drawn).
  - An OpenStreetMap dam within about 1 km of a Global Dam Watch dam is the same dam.
  - A reservoir touched by a wall is matched to it.
  - Names are borrowed between walls, reservoirs and cards.

  The v3 seed is at `gs://nature-watch-bucket/seeds/water/overture/2026-10-21.0/v3/`, and its run record is `water/README.md`.
- **Tile properties.** In the v3 tiles, `water/tiles.py` gives dots and reservoir fills to zoom 9 only `source` (and `area_km2`, or `name`). The full card starts at zoom 10. A matched OpenStreetMap wall carries only `source` and `gdw_id`. Not every dam has a point: a named OpenStreetMap reservoir without a wall has none.
- **Global Dam Watch years** (`data/water/gdw-seed/barriers.parquet`):
  - `YEAR_DAM` is set for 15,229 of the 41,145 dams; 89 are later than 2016, up to 2022.
  - 2,518 more have only `PRE_YEAR`, with `YEAR_TXT` such as "Built before 1985".
  - Of the undated ones, 23,392 read "Unknown year". Only 544 undated dams have a dam or reservoir name.
  - `REM_YEAR` and `TIMELINE` cover a few dozen dams, and end years are Deferred.
- **Global Dam Watch fields for the barrier:**
  - `DAM_TYPE`: Dam 38,910, Lock 1,152, Low Permeable Dam 886, Lake Control Dam 197.
  - `INSTREAM`: Instream 31,763, Offstream 9,382.
  - `DOR_PC`, the degree of regulation, is set on 35,168.
  - `MAIN_USE` is filled on 8,435.
  - Also `POWER_MW`, `USE_*`, `HYRIV_ID`, `URL` (1,229) and `QUALITY`.
- **OpenStreetMap.** The infrastructure seed rows (`data/water/infra/<window>.parquet`) have `wikidata`, `height` and `source_tags`. In the windows, dam tags are sparse: `start_date` is on 4 of 220 Orange dams, and `wikipedia` on 3. Weirs are `waterway=weir` and sit in the `works` layer. Task 03c found only 21 Kruger dams linked to Wikidata.
- **Windows** are in `water/boxes.yaml`: Orange, Kruger and Laos. South Africa has 1,525 Global Dam Watch dams, 590 of them dated.
- **The parcel** sets the year order, the `dam_id` rule, the one-point rule, the barrier values, and that a `dams` row exists only for a dam with a name, a year or Global Dam Watch data.

## Do this

1. **Folder.** Add a `dams/` folder with `README.md`, `requirements.txt` and tests. It reads the `water/` dam features and does not change them. Reuse `water/rules.py` and `water/tiles.py` helpers instead of copying them.
2. **South Africa.** Run the v3 dams rules over the seed blocks that cover South Africa, read from the bucket to `data/dams/`. Record the bytes read; the egress should be under $0.05.
3. **`dam_id`.**
   - A Global Dam Watch dam is `gdw:<GDW_ID>`.
   - An OpenStreetMap reservoir is `osm:<osm_id>`.
   - A wall takes the id of the reservoir it is matched to: the largest it touches, else its Global Dam Watch dam. Otherwise it is `osm:<osm_id>`.

   Count dams, and walls and reservoirs per dam, in each window. List the cases the rule leaves odd, such as a wall that touches two reservoirs, or a reservoir with several walls (saddle dams).
4. **One point per dam.** The point sits at the reservoir's pole of inaccessibility, else the wall's middle, else the Global Dam Watch point. Propose an area threshold per zoom from 10 to 13 below which the point is drawn beside its reservoir, so that a reservoir under about 4 px still shows. Render Kruger and Orange at zooms 7, 10 and 13 with `water/render.py` or a copy in `dams/`.
5. **Barrier.** Propose rules for `full`, `partial` and `unknown` from:
   - `DAM_TYPE`, `INSTREAM` and `DOR_PC`;
   - run-of-river signs (`POWER_MW` with a small reservoir);
   - OpenStreetMap tags;
   - whether a wall crosses the whole river, tested against a river source to be named, such as HydroRIVERS (`HYRIV_ID`) or OpenStreetMap waterways in the seed.

   Count each class per window, and check about 20 dams against imagery. Weirs stay in `works`; record whether they should count as partial barriers.
6. **Wikidata.** One SPARQL pull of every item that is an instance of dam or reservoir (and subclasses), with:
   - coordinates;
   - `P571` inception and `P1619` service entry;
   - height, capacity, operator (`P137`), owner (`P127`) and the English Wikipedia link.

   Save it to `data/dams/wikidata/`. Match first through the OpenStreetMap `wikidata` tag, then by name and distance (propose the distance). Count the matches and years gained, globally against Global Dam Watch, and in the windows and South Africa against OpenStreetMap too. Check 20 matches by hand.
7. **Wikipedia lists.** Parse "List of dams and reservoirs in South Africa" and Laos's list. Count what they add beyond Wikidata, then propose whether the global build reads Wikipedia lists at all.
8. **South Africa's register.** Download the Department of Water and Sanitation List of Registered Dams once to `data/dams/registers/za/`. Record its date, licence or terms, fields and row count. Match by position and name, and count the years, heights, capacities, owners and purposes it adds. Name two or three more national registers worth a later task, with their licence.
9. **Properties.** For each property a source carries (name, owner, operator, height, capacity, purpose, river), count how often it fills a field that Global Dam Watch and OpenStreetMap leave empty. The user chooses the card properties from this table.
10. **Global Surface Water.** Find out whether the yearly water history (first year with water) can be read from the public JRC files on Google Cloud Storage, or only from Earth Engine (whose billing project is unresolved). Test the first-year read on Kruger's reservoirs on the laptop, and check about 10 against dams with known years. Price the global read for the reservoirs still undated.
11. **AI search sample.** With the Claude API web search tool, ask for each of 50 dams their year of completion and a source link:
    - 25 named dams whose year is known, held out to test accuracy;
    - 25 named dams without a year.

    Choose the model and prompt with the `claude-api` skill. Record the cost, the accuracy against the known years, and how many answers are usable. Count the named dams that would still lack a year after steps 6–8, and price the full run. The key is read from `ANTHROPIC_API_KEY` in the environment, which the user sets; it is never written to a file.
12. **Table size.** Count the rows the `dams` table would hold (dams with a name, a year or Global Dam Watch data) and their average row size. Scale the window shares to a global count and size.
13. **Global cost.** For task 02, estimate the seed reads, the record build, the Supabase load and the v4 tiles; for task 06, Global Surface Water; for task 05, the AI run. Write the estimates in `cookbook/README.md`.
14. **Records.** Write in `dams/README.md`:
    - how to run each script;
    - the counts, the hand checks and the renders;
    - each source's release, licence and attribution.

    Add a draft `cookbook/recipes/dam-records-v1.yaml` with the sources in order, the match rules, the barrier rule and the chosen properties. Tests in `dams/` cover the `dam_id` rule, the point rule, the barrier rule and the matches on fixtures, without network.

## Stop for approval

Stop once, after step 13. Show:
- the `dam_id` cases;
- the renders and the proposed point thresholds;
- the barrier rule and its counts;
- the gains per source and the properties table;
- the Global Surface Water route;
- the AI sample;
- the table size and the costs.

The user chooses the card properties, the barrier rule, whether Wikipedia lists are read, and which registers follow. The recipe and the README take the choices before the pull request is ready.

## Do not

- Do not start a Batch job, write to either bucket, or write to Supabase.
- Do not change the `water/` rules, the v3 objects or the app catalog.
- Do not run the AI search beyond the 50 dams. The sample is expected to cost under $3.
- Do not use Earth Engine if it needs a billing project. Report it instead.
- Do not build end years, name search or the mine work in the parcel's Deferred section.
- Do not add a GitHub workflow that starts on push.

## Done when

- `dams/README.md` holds the counts, checks, renders, sources and licences. `cookbook/README.md` holds the estimates for tasks 02, 05 and 06.
- The draft recipe names the sources in order, the match rules, the barrier rule and the chosen properties.
- The user chose the card properties, the barrier rule, Wikipedia lists in or out, and the next registers.
- `python -m pytest cookbook` and `python -m pytest dams` pass, each in its own session.
- One pull request into `main` in naturewatch-analysis, and one into `develop` here with this file and the parcel link. Each links the other. Claude merges neither.

## How to work

Read `../naturewatch-analysis/CLAUDE.md` first. Branch `feat/task-01-dam-model-sample` from `main` there, and use the analysis venv. Approving this file approves:
- the South Africa seed read, under $0.05;
- the Wikidata, Wikipedia and register downloads, which are free;
- the AI sample, under $3.

Do this task only. Do not commit secrets. Do not add AI or tool attribution.
