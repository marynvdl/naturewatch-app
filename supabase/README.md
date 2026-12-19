# Records

`sources`, `source_releases`, `licences`, `place_categories`, `place_types`, `places`, `place_boundaries`, `conservation_area_details`, `recognition_details`, `ecoregion_details`, `place_source_ids`, `place_relationship_types`, and `place_relationships` are the Sooty Earth place store, with the stats tables below. A place is one WDPCA parcel. `place_boundaries` holds its boundary versions, and one at most is current. `place_boundaries.geom` is not granted to `anon` or `authenticated`. `places` holds no geometry: Database Honing task 08 (`20261119100000_drop_old_reads.sql`) dropped `places.geom`, `places.area_km2`, the bbox columns on `places`, and their trigger and index. The reads below use the current boundary. The hosted migration ran on 12 November 2026, after the frontend that reads the generic functions had deployed, in about 5 seconds. `vacuum full public.places` then ran as `postgres` with `supabase db query --linked`, in about 3 seconds. The Supabase MCP connects as a read-only user, and a `vacuum` run there is skipped without an error. `places` went from 3,479 MB to 8.3 MB and the database from 7,000 MB to 3,529 MB. Afterwards there were 50,937 listed conservation areas, 2,823 rows in `place_stats_preferred`, and the same 941 cropland ids and percents, in the same order, as before. The disk stays at 16 GB on purpose: Supabase shrinks a disk only during a Postgres version upgrade, the extra 8 GB costs about $1 a month, and the coming places, boundary versions, and stats will use it. The FastAPI service does not read these tables.

The map draws protected-area boundaries from the published PMTiles archive. The app has no polygon download.

The October 2026 WDPCA release is pinned in `supabase/migrations/20261021120000_records.sql` and `supabase/migrations/20261029200000_global_protected_areas.sql`: release date `2026-10-01`, the global public zip, and the SHA-256 checksum of that zip. Since `20261111100000_sources.sql` it is the `source_releases` row with `source_id` `wdpca` and `version_label` `October 2026`, and it carries the citation. `import_wdpa.py` carries the same source, version label, URL, and checksum. It downloads that URL and stops if the file is missing or the checksum differs. It does not use a local geodatabase as the source. The download stays in a work directory and is not committed. The CloudFront `/current/` file is the South Africa extract. The global October file is the object named in the pin.

`site_id` in `place_summaries` is the Protected Planet id (`https://www.protectedplanet.net/<site_id>`). It is stored as `conservation_area_details.source_record_id`. A place is matched to the source through `place_source_ids`: one confirmed `wdpa_site_pid` row per parcel, and one `wdpa_site_id` row per site, pointing at the place with the largest parcel. That row was `proposed` for a site with several parcels until a person decided whether to merge them (task 05a). Task 06 confirmed all 74: 39 kept apart and 35 merged. A merged site's SITE_PIDs all point at the kept place, whose current boundary is the union of its parcels. The hosted migrations ran on 11 November 2026 in 13 seconds. Afterwards no site row was `proposed`, 64 places were `merged`, 50,937 were published with one current boundary each, and the 35 unions were valid. In the default list only Gobiin ikh, now one place of 63,885 km², entered the first 50.

The generic reads take a place type (`20261116100000_generic_place_reads.sql`, task 05b). `place_summaries` is every published place with its current boundary's area and box, the boundary's source, and its conservation area details. `listed_places` is what the list and the map show: `place_summaries`, with a conservation area only when it is terrestrial and at least 10 km². `place_crops_percent` reads the cropland percent from `place_stats_preferred`. The functions `place_window`, `place_window_count`, `place_rank`, `place_kept_ids`, `place_filter_stats`, `place_matched`, and `places_in_extent` read them, and `place_bounds` returns the box of any published place. Since Ecoregions task 05 the list reads also take the chosen ecoregions, as in `docs/database/design.md`. That migration ran on the hosted database on 22 November 2026. As `anon`, the default and mixed-type list ids, a cropland count, and the filter stats were the same before and after, and the default list read took about 0.6 s. The largest ecoregion's list read returned its 967 confirmed conservation areas in about 0.36 s. The places page and the Places list on the map read them for `conservation_area`, and a place profile reads `place_summaries` and `place_stats_preferred`. None of these reads return geometry. Until task 08 the old names, `protected_areas` and the `protected_area*` functions, were wrappers over them, checked against the read path before task 05b. Task 08 dropped them. The hosted migration ran on 11 November 2026. As `anon`, the first 50 ids for the size, name, cropland, search, and extent cases, the filter stats, and a place's rank were the same before and after. The default list read took about 0.5 s and the filter stats about 0.47 s, as before.

Every table here has row-level security on. `anon` and `authenticated` can select rows and cannot insert, update, or delete. They see only `published` places, the details and source ids of published places, and the current boundary of a published place, without its geometry. `service_role` keeps select, insert, update, and delete on every table here, except `place_stats`.

`stat_methods` (`fact_methods` until task 07) names a formula. A sprout id is the sprout id from the recipe, which is also the STAC collection id. Since task 07 (`20261118100000_stats.sql`, `20261118110000_stats_backfill.sql`) the cropland numbers are `place_stats` rows: `crops_area`, `crops_percent`, and `valid_coverage` for each of the 941 South Africa places, from one `stat_runs` row for the 22 October 2026 Batch job, on each place's version 1 boundary. They were copied from the `facts` table, which task 08 dropped after checking every value was stored. `place_stats` is append-only: `service_role` can select and insert, not update or delete. `stat_selections` chooses `cropland-2024-v1` and `area-weighted-spheroid-v1` for 2024, and `place_stats_preferred` applies the choice to each current boundary. The hosted migrations ran on 11 November 2026 in about 7 seconds, and the database went from 6,999 MB to 7,000 MB. After them there were 2,823 `place_stats` rows, all on a current version 1 boundary, and one `succeeded` run. `place_stats_preferred` returned 2,823 rows. The 941 cropland percents in `place_crops_percent` were identical to those before the migrations: same count, same hash of every id and value. Reading `place_crops_percent` took 12 ms. The stored area, percent, and valid coverage are full precision. Square kilometres are shown to two decimal places, percent to one, and valid coverage to three.

## Recognitions

Since Database Honing task 09 (`20261120100000_recognitions.sql`, `20261120110000_recognition_places.sql`) a place is a conservation area or a recognition. The recognition types are `world_heritage_site`, `ramsar_site`, `biosphere_reserve`, `natura_2000_site`, `emerald_site`, and `other_recognition`, in category `recognition`. Which designations are recognitions is record 21 of [decisions.md](../docs/database/decisions.md), written once in `recognition_type_for_designation()`. `move_recognition_places()` gave those places their type, moved their details to `recognition_details`, and kept their ids, boundaries, source ids, and stats. A rerun moves nothing. `place_summaries` reads either details table.

`place_relationships` holds typed links between places. `anon` and `authenticated` see only `confirmed`, unretired links between published places. `place_overlaps(place_id)` returns the published places whose current boundary overlaps a place's, with the shared km² and both coverages. Only `service_role` can run it. Nothing it returns is stored, except what `derive_recognises.py` writes:

```bash
WDPA_WORK_DIR=/tmp/wdpa-work DATABASE_URL=... .venv/bin/python supabase/derive_recognises.py derive
WDPA_WORK_DIR=/tmp/wdpa-work DATABASE_URL=... .venv/bin/python supabase/derive_recognises.py compute
WDPA_WORK_DIR=/tmp/wdpa-work DATABASE_URL=... .venv/bin/python supabase/derive_recognises.py load
DATABASE_URL=... .venv/bin/python supabase/derive_recognises.py counts
DATABASE_URL=... .venv/bin/python supabase/derive_recognises.py confirm 0.5
```

`derive` inserts a `derived`, `proposed` `recognises` row from each published recognition to each published conservation area it overlaps, when the shared area is at least 1% of either place. It commits every 25 recognitions and keeps a progress file in the work directory, so a second start continues. `counts` prints, per recognition type, how many links cover at least 25%, 50%, 75%, and 90% of the park. `confirm` sets `confirmed` on derived links at or above the share given, and changes nothing else.

`derive` runs `place_overlaps()` in the database. On Micro compute it ran the hosted database out of memory, and Postgres restarted, on a Natura 2000 site of 862,145 vertices whose box overlaps 53 parks (12 November 2026). For the hosted database use `compute` and `load`. `compute` only reads the database: the published places, their current boundary ids, and their SITE_PIDs. It takes each place's shape from the filtered file of the import (a merged place is the union of its parcels), projects it to EPSG:6933, which is equal area, and writes the same links to `derive_recognises_links.tsv` in the work directory, one recognition at a time. A second start continues. It also writes a 3.5 GB shapes file there, which can be deleted after the run. `load` inserts the file in one transaction, and skips a link whose boundary is no longer current or whose pair already has an active row. Coverages from `compute` can differ from `place_overlaps()` by a fraction of a percent.

On 12 November 2026 `derive` inserted 1,162 hosted links for 875 recognitions before the restart. `compute` ran on a 16 GB workstation in 4 minutes, with a peak of 1.5 GB, and wrote 14,765 links. For the 875 recognitions done in the database it found the same 1,162 pairs, with coverages within 0.0002. `load` inserted the other 13,603, and the table holds 5 MB. The user chose to confirm at 75%: 8,015 links were confirmed (World Heritage 524, Ramsar 793, UNESCO-MAB 1,526, Natura 2000 4,062, Emerald 909, Other regional 201), and 6,750 stay `proposed`. 1,023 of the UNESCO-MAB links are from Nilgiri, over Indian Reserve Forest records that cover its area 5.6 times over.

## Photo suggestions

`suggest_photos.py` suggests Wikimedia Commons photographs for the published World Heritage Sites (Molding Places task 05) and ecoregions (Ecoregions task 06), with the rules of Wayfinding task 05b. It never approves one. An admin reviews them in Edit mode, with the places list's **Has photo suggestions** filter.

```bash
WDPA_WORK_DIR=/tmp/wdpa-work DATABASE_URL=... .venv/bin/python supabase/suggest_photos.py fetch [world_heritage_site | ecoregion]
WDPA_WORK_DIR=/tmp/wdpa-work DATABASE_URL=... .venv/bin/python supabase/suggest_photos.py counts
WDPA_WORK_DIR=/tmp/wdpa-work DATABASE_URL=... .venv/bin/python supabase/suggest_photos.py load
WDPA_WORK_DIR=/tmp/wdpa-work DATABASE_URL=... .venv/bin/python supabase/suggest_photos.py withdraw [--write]
WDPA_WORK_DIR=/tmp/wdpa-work DATABASE_URL=... .venv/bin/python supabase/suggest_photos.py restore [--write]
```

`fetch` only reads the database: each site's display name and its confirmed `wdpa_site_id`. One Wikidata query finds the items whose WDPA id (P809) matches, with their image (P18) and Commons category (P373). The query also returns each item's English Wikipedia article, and the Wikipedia API gives its free lead image (`page_image_free`), 50 articles a request. For each site it then takes the P18 file, the lead image, up to 50 files in the category, and up to 30 results of a Commons search in the File namespace by the place's name, in that order. It keeps JPEG, PNG, and WebP files at least 1,000 px wide, under a licence in `licences`, with a creator, whose title and Commons categories have none of the words map, logo, flag, locator, sign, signboard, signage, noticeboard, plan, diagram, or panel, or their plurals, and no information, interpretive, or notice board. Words match whole, so Signal Hill is kept. Categories that Commons adds by template, starting "Pages with", "Files with", "Media with", or "Uploaded with", are not read. It stops at 3 per site, at most 1 of them from search. The score is 1.0 for P18 and the lead image, 0.7 for a category file, and 0.4 for a search result, less 0.01 for each file kept before it from the same origin. The alt text is the first sentence of the Commons description, or the file name. The caption is the same first sentence, so a card shows one line, not a paragraph. It writes `suggest_photos.tsv` and caches every API response in `suggest_photos_cache/` in the work directory, so a second start sends no request twice. It pauses half a second between requests, sends `maxlag=5` to Commons, and waits at most 2 minutes on a `Retry-After`. The Wikidata query service limited clients to one query a minute on 14 November 2026, so all sites go in one query. The User-Agent is `suggest-photos/1`, or `SUGGEST_PHOTOS_USER_AGENT` when set.

`fetch` reads both place types, or only the one given. An ecoregion's item is its confirmed `wikidata_item` source id (below), and its P18 and P373 are read by item id, 150 items a query, as a longer query address is refused. An ecoregion with no item gets the Commons search only. For an ecoregion, a title with the word ecoregion or a WWF code such as `PA1219` is refused too, as those files are range maps. An ecoregion also gets up to 3 approved photographs of the published World Heritage Sites and conservation areas with a confirmed, current `located_in` link to it, on top of its 3 Commons files. Places with more of their area inside come first (`subject_coverage`), and each place's main photograph comes before any place's second. They score 0.8, less 0.01 for each before them, reuse the image, alt text, and caption, and carry the place's id. An ecoregion's row carries its ECO_ID, and `counts` and `load` find the place by it, so a file fetched from one database loads into another.

`counts` reports how many rows of the file `load` would add, and how many it would skip as already linked or refused. `load` writes them in one transaction. It first runs `purge_rejected_photos()`, which deletes the links rejected more than 30 days ago and keeps a `photo_refusals` row for each file (docs/database/design.md), and reports what it purged. Then a Commons file already in `images` is reused, otherwise it is inserted with `uploaded_by` null, and the place gets a `suggested` link with `suggested_by_pipeline` `suggest_photos/2`, the score, the alt text, and the caption. A photograph from a place inside also sets `suggested_from_place_id`. A place that already has a link to the file, in any status, or a refusal of it, is skipped, so a rerun adds nothing and a rejected or withdrawn photograph is not suggested again.

`withdraw` checks the `suggested` links of `suggest_photos/1` against these rules: a map, board, or sign by title or category, and each search result after a place's first, read from its score. It reads the categories from Commons, and prints how many it would withdraw, by reason and place type, with a few titles of each. `withdraw --write` sets them to `withdrawn` in one transaction, with `reviewed_at` and a `review_note` naming the reason.

`withdraw` read a link's origin from its version 1 score, so it withdrew some Wikidata images and Wikipedia lead images that version 1 had found only by search. `load` then skipped them as already linked. `restore` reads the links withdrawn as `suggest_photos/2: search`, and finds the Wikidata image (P18) and English Wikipedia lead image of each one's place, with the same queries as `fetch`, and no Commons request. It prints how many links have one of those files, by origin and place type, with a few titles. A title `fetch` would refuse is left withdrawn. `restore --write` sets them back to `suggested` as `suggest_photos/2`, scored 1.0, with no review time or note, in one transaction. Links withdrawn for a title or a category stay withdrawn.

The hosted migration ran on 16 November 2026. The one approved link from task 04 was already main, so nothing else changed. The same day `fetch` found suggestions for 195 of the 207 World Heritage Sites: 3 for 186 sites, 1 or 2 for 9, and none for 12. Of the 572 rows, 37 are Wikidata images, 56 category files, and 479 search results, over 570 distinct files. `load` added 570 `images` rows, all Commons links with `uploaded_by` null, and 572 `suggested` links, in one transaction. As `anon`, no suggested link is readable, `images` still shows only the one approved photograph, and `photo_queue` cannot be called.

On three sites, Wikidata had a WDPA id for one, Maloti-Drakensberg Park. Its image and two other UNESCO photographs have no licence code on Commons, and were refused. The name search supplied the rest.

For ecoregions, the hosted `fetch` ran on 22 November 2026, after the matching below, and read every response from the cache of the local run the same day. The local run sent 1,900 requests, and Commons often asked it to wait under `maxlag`. It found suggestions for 823 of the 846 ecoregions, and none for 23. Of the 2,226 rows, 504 are Wikidata images, 806 category files, and 916 search results, over 2,148 distinct files. The title filter refused 2,162 files, most of them range maps. `load` added 2,129 `images` rows, reusing 19 files already stored for World Heritage Sites, and 2,226 `suggested` links. As `anon`, no ecoregion photograph is readable.

### Ecoregion Wikidata items

`match_ecoregion_wikidata.py` matches each published ecoregion to its Wikidata item (Ecoregions task 06). `suggest_photos.py` reads the match. Descriptions from Wikipedia, which would read it too, are deferred (Ecoregions parcel).

```bash
WDPA_WORK_DIR=/tmp/wdpa-work DATABASE_URL=... .venv/bin/python supabase/match_ecoregion_wikidata.py fetch
WDPA_WORK_DIR=/tmp/wdpa-work DATABASE_URL=... .venv/bin/python supabase/match_ecoregion_wikidata.py counts
WDPA_WORK_DIR=/tmp/wdpa-work DATABASE_URL=... .venv/bin/python supabase/match_ecoregion_wikidata.py load
```

RESOLVE holds no Wikidata id or WWF code. `fetch` only reads the database: each ecoregion's name, ECO_ID, and `ECO_BIOME_`. One Wikidata query reads every item with a WWF ecoregion code (P1294), with its English label and aliases, its One Earth ecoregion ID (P12161), and its English Wikipedia article. An ecoregion matches an item when its name, in lower case without accents and punctuation, equals the label or an alias, or else when the name as a slug equals the One Earth ID, and one of the item's codes is in the ecoregion's realm. RESOLVE's realm codes `AF`, `NE`, `NO`, `IN`, and `AU` are WWF's `AT`, `NA`, `NT`, `IM`, and `AA`. Several items for one ecoregion, or one item for several, are ambiguous and left unmatched. The hand-match file `supabase/ecoregion_wikidata.tsv` (`eco_id`, `wikidata_item`, `note`) wins over the automatic match. `fetch` writes `ecoregion_wikidata.tsv` and `ecoregion_wikidata_unmatched.tsv`, with the candidates of an ambiguous ecoregion or of one whose name matches in another realm, to the work directory.

`counts` reports what `load` would do. `load` inserts each match as a confirmed `wikidata` / `wikidata_item` row in `place_source_ids`, in one transaction, found by ECO_ID. A stored match is kept. A match that differs from a stored one, or an item already matched to another place, is reported and not written.

On 22 November 2026, 722 ecoregions matched automatically: 628 by label, 21 by alias, and 73 by One Earth ID. 692 of the matched items have an English Wikipedia article. Of the rest, 4 were ambiguous and 6 matched an item whose WWF code is in another realm. The user confirmed those 10 in the hand-match file, which leaves 114 with no candidate, mostly ecoregions split or renamed in 2017. The hosted `load` added 732 confirmed `wikidata_item` rows.

## Ecoregions

Since Ecoregions task 01 (`20261127100000_ecoregions.sql`) a place can be an `ecoregion`, in category `ecology`, with `ecoregion_details`: the RESOLVE biome, realm, and raw source row. `place_summaries` reads its realm. The source is `resolve-ecoregions`, release `2017`, which pins the zip's URL and SHA-256 checksum.

```bash
ECOREGIONS_WORK_DIR=/tmp/ecoregions-work .venv/bin/python supabase/import_ecoregions.py build
ECOREGIONS_WORK_DIR=/tmp/ecoregions-work DATABASE_URL=... .venv/bin/python supabase/import_ecoregions.py upload
ECOREGIONS_WORK_DIR=/tmp/ecoregions-work DATABASE_URL=... .venv/bin/python supabase/import_ecoregions.py check
```

`build` downloads the pinned zip and stops on a checksum mismatch. It leaves out Rock and Ice (`ECO_ID` 0), repairs the 69 invalid shapes with `make_valid`, and stops if a repair changes the geodesic area by more than 0.01%. It writes `ecoregions.tsv.gz`, 846 rows of 159 MB, with each shape's geodesic km², in about 2 minutes. `upload` writes each ecoregion whole: a published place, its current version 1 boundary, a confirmed `eco_id` source id, and its details. It commits every 25 rows or 4 MB of geometry, and a second start skips the `ECO_ID`s already stored. `check` is read-only. It wants 846 published ecoregions, each with one valid current version 1 boundary, one confirmed source id, and details, and each `area_km2` within 0.01% of the file's geodesic km².

On the local stack on 21 November 2026, `upload` took 22 seconds and `place_boundaries` grew to 187 MB. `check` found an area difference of at most 8e-12, and 132,239,892 km² in all.

The hosted load runs from a laptop, with `SUPABASE_ACCESS_TOKEN` set instead of `DATABASE_URL`. The Hosted import rules below were written for the 2 GB WDPCA load. This one is 846 rows in small committed batches that continue after a dropped connection.

The hosted migration ran on 21 November 2026 in about 6 seconds. `upload` then ran from a laptop in 13 minutes 34 seconds, in 67 committed batches, with no dropped connection, and `check` passed with the same totals as the local load. The database went from 3,550 MB to 3,737 MB, and `place_boundaries` from 3,455 MB to 3,642 MB. Afterwards 51,783 places were published: 846 ecoregions, 39,457 conservation areas, and 11,480 recognitions. `anon` reads all 846 ecoregions' details and summaries.

### Ecoregion links

Since Ecoregions task 02, `derive_ecoregion_links.py` writes a derived `located_in` link from each published conservation area and recognition to each published ecoregion it lies in:

```bash
ECOREGIONS_WORK_DIR=/tmp/ecoregions-work DATABASE_URL=... .venv/bin/python supabase/derive_ecoregion_links.py compute
ECOREGIONS_WORK_DIR=/tmp/ecoregions-work DATABASE_URL=... .venv/bin/python supabase/derive_ecoregion_links.py load
DATABASE_URL=... .venv/bin/python supabase/derive_ecoregion_links.py counts
DATABASE_URL=... .venv/bin/python supabase/derive_ecoregion_links.py confirm 0.1
```

The park is the subject and the ecoregion the object, so `subject_coverage` is the share of the park inside the ecoregion. The overlap is computed on the laptop, not in the database, because `place_overlaps()` ran the hosted Micro database out of memory (see Recognitions above). `compute` only reads the database. It reads the current boundaries of the published ecoregions, cuts each on a 1° grid (first 10°, then 1°), and projects the pieces to EPSG:6933, which is equal area. It then streams the current boundaries of the published parks in batches of 200, cuts each the same way, and intersects each piece with the ecoregion pieces of its cell. It writes `ecoregion_links.tsv`, one row per pair whose shared area is at least 1% of either place, and keeps a done file so a second start continues after the last park. `load` inserts the file as `proposed` rows in one transaction, as `derive_recognises.py load` does, and a rerun inserts nothing. `counts` prints, per park type and for 1%, 5%, 10%, 25%, and 50% of the park, the links, the parks with and without a link, and the median ecoregions per linked park. `confirm` sets `confirmed` on derived links at or above the share given.

On the local stack on 21 November 2026, cutting the 846 ecoregions took 48 seconds with a peak of 1.6 GB. Their EPSG:6933 areas were within 0.04% of `area_km2` on the spheroid. The ecoregion of 496,541 vertices, taken as a park, took 7.6 seconds and linked only to itself.

The hosted run was on 21 November 2026, from a laptop with `SUPABASE_ACCESS_TOKEN` set. `compute` took 73.7 minutes for 50,937 parks, with 6 minutes of CPU, so reading the boundaries set the pace. Its peak was 1.6 GB, and no park failed. It wrote 61,727 links. 55 parks, offshore, have none. `load` inserted all 61,727 in 62 seconds. At each share of the park, the links and the parks left with none were: 1%, 61,719 and 55; 5%, 59,542 and 83; 10%, 57,914 and 100; 25%, 54,554 and 160; 50%, 50,389 and 548. The median is one ecoregion per park at every share. The user chose to confirm at 10%, which leaves out the slivers where a park's edge crosses a coarser RESOLVE line. 57,914 links were confirmed (conservation areas 45,002, Natura 2000 9,671, Ramsar 1,252, Emerald 1,141, UNESCO-MAB 320, World Heritage 307, Other regional 221), and 3,813 stay `proposed`. `anon` reads the 57,914. The database went from 3,737 MB to 3,918 MB: `place_relationships` from 6.9 MB to 38 MB, and `audit_log` to 152 MB, because it logs every insert and every confirmation.

## Local database

```bash
supabase start
supabase db reset
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
  -v ON_ERROR_STOP=1 \
  -f supabase/tests/records_fixture.sql
```

The fixture rolls back. It expects `places` to be empty, so run it before the import.

## Boundaries

Database Honing task 05 copied each site's geometry from `places.geom` into `place_boundaries` in committed batches, with a runner script and `backfill_place_boundaries()`, then merged each site's parcels with `merge_wdpa_site_parcels()`. Task 05a undid the merge with `unmerge_wdpa_site_parcels()`: each parcel has its own current boundary, and the site unions stay as superseded versions. The hosted migration ran on 11 November 2026 on Micro compute, in 16 seconds. The database grew from 6,990 MB to 6,996 MB: 186 boundaries, 51,001 current, and 74 `proposed` site rows. Task 08 removed the runner and the three functions with `places.geom`.

The hosted backfill ran on 10 November 2026, on Micro compute (1 GB of memory) with a 16 GB disk. The switch to Large did not take effect, and Micro was enough. It called `backfill_place_boundaries()` through `supabase db query --linked`, one committed batch of 500 sites per call, then ran the `verify` queries the same way. 50,889 boundaries took 15 minutes (the slowest batch 26 s), and the GiST index 41 s. The database grew from 3,541 MB to 6,989 MB, of which `place_boundaries` is 3,447 MB. For 3 sites whose two parcels share an edge, the union is larger than the sum of the parcels by 11 to 27 m², about 3 × 10⁻⁹ of the area, from the vertices the union adds where edges meet. `verify` allows 10⁻⁶. The first list reads afterwards were slow while `places` came back into the cache, and one search hit the anon time limit once.

### Uploaded boundaries

An admin uploads a replacement boundary on a place's Status tab (`submit_boundary`, then `approve_boundary`). It becomes current `unchecked` and `pending`. To check it, run `check_boundaries.py measure --unchecked`, then `load --unchecked`, with the same connection as the other scripts. `measure --unchecked` reads only the current boundaries still `unchecked` and writes `boundary_measures_unchecked.tsv` afresh in `BOUNDARY_QC_WORK_DIR`. The map draws the new boundary after the places archive is rebuilt (naturewatch-analysis `places/README.md`).

### Redrawn boundaries

`redraw_boundary.py` redraws an out-of-date boundary from the laptop (Management Units task 05, [decision record 26](../docs/database/decisions.md#26-boundary-sources-wdpca-and-contributions)). `cut` only reads: it writes the place's current boundary with another place's cut out to `REDRAW_WORK_DIR`. `submit` calls `submit_boundary` with a source, then `approve_boundary`, as the admin `ADMIN_USER_ID`. A WDPCA cut names source `wdpca` and the WDPCA boundary it was cut from. Any other source needs a licence in `sources`. `retire-redrawn` retires each `redrawn` link of a rules file whose overlap has fallen below half of the smaller area. Then check the new boundary as above.

```bash
REDRAW_WORK_DIR=/tmp/redraw DATABASE_URL=... .venv/bin/python supabase/redraw_boundary.py cut PLACE_ID WITHOUT_ID
REDRAW_WORK_DIR=/tmp/redraw ADMIN_USER_ID=... DATABASE_URL=... .venv/bin/python supabase/redraw_boundary.py submit PLACE_ID /tmp/redraw/redraw_PLACE_ID.geojson --source wdpca --derived-from BOUNDARY_ID
ADMIN_USER_ID=... DATABASE_URL=... .venv/bin/python supabase/redraw_boundary.py retire-redrawn TZA
```

## Stale records

`find_stale_records.py` finds WDPCA records that look out of date, for a person to decide (Management Units task 03). It only reads the database, and it writes to `STALE_WORK_DIR`. Its connection is the importer's. It reads `STATUS`, `STATUS_YR` and `REP_AREA` from the importer's filtered file in `WDPA_WORK_DIR`. The script and its thresholds are documented at its top.

```bash
WDPA_WORK_DIR=/tmp/wdpa-work STALE_WORK_DIR=/tmp/stale-work DATABASE_URL=... .venv/bin/python supabase/find_stale_records.py report TZA
STALE_WORK_DIR=/tmp/stale-work DATABASE_URL=... .venv/bin/python supabase/find_stale_records.py osm-coverage TZA TZ
```

`report` takes every `overlaps` link, in any status, with a published conservation area of the country on either side. It writes `stale_<iso3>.csv`, one row per pair, with both places' designation, status, year, mapped and reported area, the share of each inside the other, and its signals. A pair flagged as a newer area inside an older one also gets the older area with the newer one cut out. `stale_<iso3>.json` holds the counts by signal, the thresholds, and the counts at other thresholds.

`osm-coverage` reads the OpenStreetMap protected areas of 10 km² or more in Overture `base/land_use` release `2026-10-21.0`, inside Overture's land outline of the country. The second argument is the outline's two-letter code. It writes only totals, to `osm_coverage_<iso3>.json`:

- by designation, how many places have a matching OpenStreetMap area, where each holds half or more of the other;
- how many OpenStreetMap areas no place covers by half;
- how many carry a protection tag.

It writes no list of records. Nothing it finds is used to fix a record ([decision record 26](../docs/database/decisions.md#26-boundary-sources-wdpca-and-contributions)).

## Area role rules

`apply_area_rules.py` makes conservation areas additional designations of the unit they lie in, from a country's rules in `area_role_rules/<iso3>.json` (Management Units task 04, [decision record 25](../docs/database/decisions.md#25-management-units-and-additional-designations)). The rules and how they are applied are documented at the script's top. Its connection is the importer's, and it writes to `AREA_RULES_WORK_DIR`.

```bash
AREA_RULES_WORK_DIR=/tmp/area-rules DATABASE_URL=... .venv/bin/python supabase/apply_area_rules.py report GBR
AREA_RULES_WORK_DIR=/tmp/area-rules ADMIN_USER_ID=... DATABASE_URL=... .venv/bin/python supabase/apply_area_rules.py apply GBR
```

`report` only reads. It writes `area_rules_<iso3>.csv`, one row per proposed `overlaps` link with its decision, rule and note, and `area_rules_<iso3>.json`, the counts, the pairs no rule covers, and each unit's additional designations. `apply` stops unless the live decisions match the last report. It calls `review_overlap` for each decided link in one transaction, as the admin `ADMIN_USER_ID`, and writes `area_rules_<iso3>_applied.csv`. To undo a run, call `review_overlap(link, 'undo')` for those links in reverse order.

A rules file can also hold `decisions`: links decided by hand, applied first and before any rule, each with its reason and, for `replaced` and `redrawn`, its source (Management Units task 05). `replaced` hides the place as replaced by the other end. `apply` leaves a `redrawn` link alone, and `redraw_boundary.py retire-redrawn` retires it after the redraw.

Task 06 added three things. A rule with `"added": "outer"` adds the large outer area, such as an Eco Sensitive Area, which then hangs from every unit inside it. A keep rule (`keep` and `with`) confirms links between two kinds of real units and changes no role. `report` and `apply` take several ISO3 codes or a batch name from `area_role_rules/batches.json`. A batch is applied in one transaction. An area that already holds additional designations is not added, and a link whose ends lie in two countries is left out.

```bash
AREA_RULES_WORK_DIR=/tmp/area-rules ... .venv/bin/python supabase/apply_area_rules.py report africa
```

`derive_overlaps.py remaining` reads the `compute` links file and the live places. It counts the pairs between two published management units by country and by share of the smaller place, each as kept, proposed or never loaded, and writes `remaining.csv` and `remaining.json`. A pair with a redrawn place is listed apart, because the file holds its WDPCA shape.

## Import

The script needs Python with the GDAL bindings (`osgeo`), `psycopg`, `shapely`, and `pyproj`.

```bash
python3 -m venv --system-site-packages .venv
.venv/bin/pip install -r supabase/requirements.txt
```

Follow this procedure for this release and for the next places import. It has five steps. Only `upload` changes the database.

1. `build` downloads the pinned zip, checks its checksum, and reads the geodatabase. It keeps terrestrial polygons whose area can reach 10 km², checks each one is valid, and writes `filtered.tsv.gz` and `manifest.json` to the work directory. It then removes the extracted geodatabase to free space. It makes no database connection. The manifest records the counts and a checksum of the file. Review those counts before anything is uploaded.
2. `probe` times a connection to the database for two minutes and tests one small `COPY`. Nothing stays in the database. Run it before a long upload, and run it alone to test a connection.
3. `reconcile` only reads. It copies the file in the same batches into temp tables and matches each record to a stored place on its SITE_PID, as record 4 of [decisions.md](../docs/database/decisions.md) says. Each record gets one class:
   - `unchanged`: a known SITE_PID whose current boundary is byte-identical.
   - `reshaped`: a known SITE_PID whose shape changed, with an intersection over union on the spheroid of at least 0.95 (`RESHAPED_MIN_IOU` in the script).
   - `very_different`: a known SITE_PID whose shape changed more than that.
   - `new_in_known_site`: an unknown SITE_PID whose SITE_ID is stored.
   - `new`: an unknown SITE_PID and SITE_ID.
   - `missing`: a stored SITE_PID that the file does not have, or that is now under 10 km². When `new` records overlap its current boundary, their SITE_PIDs are listed as split or join candidates.

   A record can also carry flags: `site_id_changed`, `merged_place` (its place holds several SITE_PIDs: each parcel is compared with the merged union, so it is `very_different` and `upload` stops; the comparison with the union of the parcels comes with the next import), `no_current_boundary`, `under_10_km2`, or `compare_failed` (PostGIS could not compare the shapes). An unknown SITE_PID under 10 km² is left out, as `upload` leaves it out. Only the geometries of new records are kept, for the split and join check. The report is `reconciliation.csv` (one row per record: SITE_PID, SITE_ID, class, place id, intersection over union, flags, candidates) and `reconciliation.json` (the counts, the release, the file checksum, and whether it is clean) in the work directory.
4. `upload` runs `reconcile` first. It writes nothing unless every record is `unchanged` or `reshaped` and none has a flag. The writes for the other classes (draft places, `proposed` boundaries and mappings) are not built yet. Then it copies the file in committed batches of 50 rows or 4 MB. For each record it updates the place's name, its `conservation_area_details`, and `last_seen_release_id` on its `wdpa_site_pid` row. A `reshaped` record gets the next boundary version in `place_boundaries`, `approved` and current, with the release, its SITE_PID, and the Protected Planet page. The old version is superseded in the same transaction. After the last batch, each site's `wdpa_site_id` row, `confirmed` or `proposed`, gets `last_seen_release_id`. It never adds one. It never inserts or deletes a place. It stops if the file no longer matches its manifest. A dropped connection reconnects and continues, and the retry count resets whenever a batch committed. A second start skips the records already marked as seen for the release. If an older `places_load` exists, `upload` refuses to start. Its rows have the `places` columns from before task 04.
5. `merge` only reads. It compares the stored parcels with the file and prints the counts, the site count, any invalid current boundary, and the `place_stats` count. It also fails if a site has no `wdpa_site_id` row. It fails if a stored place is not in the file, is under 10 km², or is invalid, or if fewer places are stored than the file has with `GIS_AREA >= 10`.

`attributes` builds the filtered file if needed. For places already stored, it sets:

- `designation_type` (WDPCA `DESIG_TYPE`) on both details tables;
- `legal_status` (`STATUS`, as WDPCA writes it) and `status_year` (`STATUS_YR`, empty where WDPCA writes 0) on `conservation_area_details`;
- `criteria` (`INT_CRIT`) on `recognition_details`.

A merged place takes the values of its lowest SITE_PID. It writes nothing else and commits every 5,000 records. It reports the rows it changed, the stored conservation areas by status with how many have no year, and the stored places the file does not have.

The manifest lists the filtered file's columns, and a file built with other columns is built again. The columns `designation_type` and `criteria` came with task 09. `legal_status`, `status_year` and `reported_area_km2` (`REP_AREA`, which is not stored) came with Management Units task 03. `upload` also writes `designation_type`, `legal_status` and `status_year`, and updates `recognition_details` for a recognition.

`run`, the default, does `build`, a 30 second `probe`, and `upload`. Run `reconcile` on its own to see the report without writing. Run `merge` afterwards.

```bash
export WDPA_WORK_DIR=/tmp/wdpa-work
DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
  .venv/bin/python supabase/import_wdpa.py run
DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
  .venv/bin/python supabase/import_wdpa.py merge
```

The script prints the count of terrestrial polygons, the count with `GIS_AREA >= 10`, then the count stored. Calculated `area_km2` from PostGIS decides what is stored. A polygon whose area the script cannot measure is kept and counted as `unmeasured` in the manifest, so a measuring fault cannot drop a place.

```sql
select count(*) from listed_places where place_type_id = 'conservation_area';
```

Check the checksum refusal, the area filter, and the reconciliation locally, without a download of the real file. `test_reconcile_local.py` needs the local database after `supabase db reset`, with no places. It runs in one transaction and rolls back. It is skipped when the database is not running.

```bash
.venv/bin/python -m unittest supabase/tests/test_import_wdpa.py supabase/tests/test_reconcile_local.py \
  supabase/tests/test_derive_recognises_local.py
```

## Hosted import

The global October 2026 load was run on 31 October 2026. It stored 51,001 places (`protected_areas`: 51,001, South Africa 941 with their 941 cropland facts) and the database grew from 0.8 GB to 3.5 GB. 25 polygons were measured under 10 km² and left out. The database was on Nano (0.5 GB of memory) when the load began. It crashed into recovery under the geometry inserts and the connection dropped repeatedly. A temporary move to Large (8 GB, about $0.15 an hour) finished the load, then it went back down. Before the next global load, check the compute size. Use Large or bigger for the load and keep the disk free for the new rows.

Do not run this against the hosted database until the row count, the database size, and the compute size are accepted.

The October 2026 global zip is 2,051,430,236 bytes. Reading that zip, without storing it, counts 490,511 terrestrial polygons in `WDPA_WDOECM_poly_Oct2026`. 51,001 of those have `GIS_AREA` of at least 10. The point layer and the source table are not stored. The stored count is the calculated `area_km2 >= 10` line, which can differ. Record `select count(*) from protected_areas` and `pg_size_pretty(pg_database_size(current_database()))` after the check passes.

Do not run the hosted load from a laptop, and do not hold the load in one transaction. A single long transaction rolls back the whole load when a connection drops. Do not send a bulk load through the Supabase pooler. Filter and validate the file first, then copy it in committed batches. Do not upload a polygon the database will reject. Check the free disk before loading: a stage table and `places` together can fill it.

Run it on Fly app `naturewatch-places-import` in London (`lhr`). That app is only this load. Do not deploy it as `naturewatch` or `naturewatch-demo`. The machine is `performance-2x` with 4 GB of memory, about $0.10 an hour in London. A 12 GB volume named `places_import` is mounted at `/tmp` for the zip, the geodatabase, and the filtered file. The work directory is on that volume, so a stopped machine does not download or filter again. The machine does not restart on its own. Destroy the app and the volume when the load has committed. A stopped machine and a leftover volume keep billing.

Apply the migrations first. The app secret `SUPABASE_ACCESS_TOKEN` is a Supabase access token. The script mints a short-lived login role each time it connects, connects directly to `db.fwfbmvwdbsutmalhszvi.supabase.co`, and runs `set role postgres`. A login or connection timeout is retried with a growing pause. The script sets `statement_timeout` and `idle_in_transaction_session_timeout` to 0 and turns on TCP keepalives. Do not commit the token, a database URL, or the service-role key. Do not put the service-role key in the frontend.

```bash
fly apps create naturewatch-places-import
fly volumes create places_import \
  --app naturewatch-places-import \
  --region lhr \
  --size 12 \
  --yes
fly secrets set --stage --app naturewatch-places-import \
  SUPABASE_ACCESS_TOKEN="..."
fly deploy supabase \
  --config supabase/hosted-import/fly.toml \
  --dockerfile supabase/hosted-import/Dockerfile \
  --app naturewatch-places-import \
  --ha=false \
  --no-public-ips \
  --depot=false \
  --remote-only \
  --vm-size performance-2x \
  --vm-memory 4096 \
  --primary-region lhr \
  --yes
fly logs --app naturewatch-places-import
```

Use absolute paths for `--config` and `--dockerfile` if Fly reports the Dockerfile as not found. A machine that is stopped stays stopped after a deploy, so start it with `fly machine start MACHINE_ID --app naturewatch-places-import`.

Deploy starts `run`: `build`, a 30 second `probe`, then `upload`. To go step by step, deploy with `--env WDPA_STEP=build`, then run `probe`, then `upload`, one at a time. If a volume reports "insufficient resources", destroy it and create a new one. To test only the connection, deploy with `--env WDPA_STEP=probe --env WDPA_PROBE_SECONDS=900`. The log shows ping times. A step that fails stays stopped. Start it again with `fly machine start`. It continues from the files and rows already there.

The log prints, in order:

- `download started` and `geodatabase ready`.
- `terrestrial polygons read` with the number kept, every 10,000 polygons.
- The manifest counts, then `probe pings` and `probe copy`.
- `sent` with the count of the file, every 500 rows, then `stored`.

Before `upload`, check the free disk: `select pg_size_pretty(pg_database_size(current_database()));`. Then run the check on the same machine and volume:

```bash
fly machine list --app naturewatch-places-import
fly machine update MACHINE_ID --env WDPA_STEP=merge --yes \
  --app naturewatch-places-import
fly logs --app naturewatch-places-import
```

The check prints the counts and `check ok`. Then confirm the hosted counts and that a South Africa place still has its cropland fact, then destroy the app. That removes the machine, the volume, and the token.

```bash
fly apps destroy naturewatch-places-import --yes
```
