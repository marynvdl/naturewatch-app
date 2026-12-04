# Task 03c — Water: dams named but not walled

Parcel: [Water](../../parcels/water.md). Shared design: [Threat Layers](../../parcels/threat-layers.md#shared-design).

Repository: naturewatch-analysis. Start from `main`. Task 03b is merged (analysis #51, app #501).

## Goal

Draw the water OpenStreetMap names as a dam or reservoir even where no dam wall is mapped, name a Global Dam Watch reservoir that has no name of its own, and draw the natural lakes a dam controls as lakes, and give each dam and reservoir a name wherever its wall or water has one. Build `dams-2026-10-v3` and publish it as `gs://nature-watch-tiles/water/2026-10/v3/water.pmtiles`, with a new water seed and `dams` sprout. Record what the runs cost.

## Facts already stored

- On 4 December 2026 the user found Kruger dams missing from v2: Makhohlola Dam, Silolweni Dam, Zambhala Waterhole and a dam near Camp Shawu. The first three are OpenStreetMap `water/water` polygons tagged only `natural=water`. The nearest OpenStreetMap dam wall is 3.7–8.9 km away, and the nearest Global Dam Watch dam 7.6–44 km. Mtshawu Dam is drawn, but only as a Global Dam Watch reservoir that has no name, so its OpenStreetMap name is dropped.
- In the Kruger read (`data/water/check/kruger-basewater.parquet` in naturewatch-analysis), 85 water polygons are named "… Dam". 36 touch an OpenStreetMap dam and 17 are inside a Global Dam Watch reservoir. The 126 named "… Waterhole" are mostly fed by boreholes. In the Orange and Laos windows, 9 and 1 water polygons are named "… Dam".
- The user chose option 1 on 4 December 2026: a water polygon, pond or lake whose name says dam or reservoir is a reservoir, with or without a wall. Waterholes stay out. Any that are not reservoirs are left to the correction mask.
- The v2 list is matched by only 3,723 of the 19,280 named polygons a dam touches. Common words in the other names include göleti (251), tank (188), presa (104), açude (89), nádrž (36), سد (81), яз. (31), wewa (30) and millpond (56). Pond words that usually mean a dammed pond also recur: пруд (256), ставок and став (139), rybník (84), Teich (62) and étang (384). Étang also names large coastal lagoons, such as the Étang de Berre at 155 km². General words (lake, pond, lac, lago, laguna, loch, pool, waterhole) do not tell a reservoir from a lake.
- On 4 December 2026 the user chose two lists: clear dam and reservoir words at any size, and pond words only up to 10 km².
- `dams-2026-10-v2` already has the list `osm_reservoirs.touched.reservoir_names` (水库, reservoir, embalse, represa, barragem, Stausee, водохранилище, waduk, `\bdam\b` and others). A touched polygon is a reservoir when it is at most 10 km², or at any size when its name matches. The v2 seed holds only the touched polygons, so it lacks the named polygons no dam touches.
- Global Dam Watch marks a reservoir whose dam controls a natural lake with `LAKE_CTRL`: 171 `Yes` (214,392 km², about 41% of its reservoir area, among them Lake Victoria, Baikal, Lake Winnipeg, Ontario, Onega, Vänern and Saimaa), 33 `Maybe` and 4 `Enlarged`. v1 and v2 draw them all as reservoirs. Of the 171, OpenStreetMap tags at least half the area of 21 as a reservoir, among them Lake Pedder, Manicouagan, Blåsjø, Tharthar and Satpara, and less than a fifth of 149. Notigi Reservoir, Garden Lake Reservoir and McKinnsey Slough Impoundment are named as reservoirs. The Dutch Delta lakes and La Rance are closed sea arms and estuaries, and Lake Minnewanka was raised 30 m; these stay with the correction mask.
- On 4 December 2026 the user chose to draw the natural lakes as lakes, without dropping true reservoirs: a `LAKE_CTRL = Yes` reservoir is a lake unless OpenStreetMap tags at least half its area as a reservoir or its name matches `reservoir_names`. `Maybe` and `Enlarged` stay reservoirs.
- Names are missing on most dams. 31,049 of the 41,145 Global Dam Watch dams have neither a dam nor a reservoir name, and `ALT_NAME` fills none of them. In the Kruger block, 82 of 2,261 OpenStreetMap dam walls are named. 208 unnamed walls touch a named water polygon, and 20 named walls touch unnamed water. Overture keeps only the primary name, and only 21 Kruger dams link to Wikidata. On 4 December 2026 the user asked for every dam name the data allows.
- Version 2 is published and stays:
  - the seed at `gs://nature-watch-bucket/seeds/water/overture/2026-10-21.0/v2/`, 2,185,222 rows;
  - the `dams` sprout at `.../sprouts/dams/2026-10/v2/`;
  - `water/2026-10/v2/water.pmtiles`, 739,823,479 bytes.

  The runs and their cost of about $0.55 are in `water/README.md`.

## Do this

1. **Recipe.** Add `cookbook/recipes/dams-2026-10-v3.yaml`, copied from v2, with:
   - `osm_reservoirs.named`: a `water/water`, `pond` or `lake` polygon, touched or not, is a reservoir when its name matches `reservoir_names` at any size, or `pond_names` at up to 10 km². Both rules read these lists from one place.
   - `reservoir_names`: the v2 list, plus presa, açude, göle(ti), tank, wewa, nádrž, přehrada, zbiornik, سد, язовир and яз., водосховище, millpond and mill pond, réservoir, retenue, lac de barrage, invaso, diga, serbatoio, Speicher, Staubecken, stuwmeer, tározó, akumulacija, tekojärvi, 貯水池, 댐, đập, อ่างเก็บน้ำ, empangan, embung, tranque, jagüey, bwawa, जलाशय and बांध, matched as whole words where the script has word breaks.
   - `pond_names`: пруд, ставок, став, rybník, Teich and étang.
   - a seed at `gs://nature-watch-bucket/seeds/water/overture/2026-10-21.0/v3/`;
   - the sprout at `.../sprouts/dams/2026-10/v3/`;
   - the archive at `gs://nature-watch-tiles/water/2026-10/v3/water.pmtiles`.

   `water/rules.py` reads v3, and v1 and v2 stay as published. Point the `water-works` recipe's `tiles.path` at the v3 archive.
2. **Seed.** The seed job writes v3: the v2 rows, plus the named polygons whose home is the block. The record counts the named rows apart from the rest.
3. **Rules and cards.** A named polygon is an OpenStreetMap reservoir and follows the v2 rules: it is dropped where it meets a Global Dam Watch reservoir, and keeps its own card. A Global Dam Watch natural lake, as chosen above, is not drawn or burned as a reservoir. Its dam keeps the card, on the nearest matched wall or on the point, and OpenStreetMap polygons that meet it are still dropped. The recipe names the rule and its 0.5 share. Names are borrowed across the link between a dam and its water, and each card shows one name:
   - an OpenStreetMap dam wall: its own name, else the name of the largest named water polygon it touches;
   - an OpenStreetMap reservoir: its own name, else the name of a named wall that touches it (the nearest, then the lowest `osm_id`);
   - a Global Dam Watch card: the OpenStreetMap dam name, `DAM_NAME`, `RES_NAME`, the name of the largest named OpenStreetMap reservoir it meets, then the name its matched wall borrowed.
4. **Word count.** On the laptop, read only the names, classes and bboxes of Overture `base/water` `2026-10-21.0` polygons, with no cloud job. For each word, count the polygons it would add worldwide and their area from the bbox, with a few examples. Drop a word whose matches are mostly not reservoirs, and record why.
5. **Laptop check.** In Kruger, Orange and Laos, count the new reservoirs and cells against v2. Check that Makhohlola Dam and Silolweni Dam become reservoirs, Zambhala Waterhole does not, and Mtshawu Dam's card is named. List the Global Dam Watch reservoirs that become lakes, with their share, for the user to see. Count the dams, walls and reservoirs that gain a name, by rule.
6. **Pilot.** Run the seed, sprout and tiles for `30S_030E`, with the sprout and tiles to scratch. Record the figures and redo the cost.
7. **Stop for approval.** Show the pilot, the checks and the revised cost, and open the pilot in `water/preview.py` on port 5173. Start the full jobs only after the user approves.
8. **Full runs.** Submit the seed, then `submit sprout --layers dams` once every seed block has a record, then the tiles. Record each job in `water/README.md` and return without waiting. Compare the sprout's reservoir cells with v2 for each block before submitting the tiles. A block may lose cells only to the natural lakes.
9. **Checks.** Cut Kruger, Orange and Laos from the v3 VRT: cells only gain reservoir over v2. Lake Victoria and Baikal have no reservoir cells, and Lake Pedder and Manicouagan keep theirs. The archive answers 206 with CORS and the cache header, and names its sources. At zoom 13 in Orange, every v2 card is still there.
10. **Records.** Write the run records and costs in `water/README.md` and the v3 objects in `docs/pipelines.md`. Delete the scratch. Tests in `water/` cover the name rule (a named untouched pond is kept, a waterhole is not, a pond word over 10 km² is not, a named polygon meeting a Global Dam Watch reservoir is dropped), the natural lake rule (a lake, one OpenStreetMap tags as a reservoir, one named as a reservoir), the borrowed names (a wall from its water, a reservoir from its wall, a Global Dam Watch card from its wall's water), the seed's named rows, and the borrowed name of a Global Dam Watch reservoir.

## Do not

- Do not overwrite or delete any v1 or v2 object.
- Do not change the `water-works` rules, sprout or classes, or the zooms and Tippecanoe flags.
- Do not add waterholes or the general words, and do not cap the clear reservoir words.
- Do not touch the app catalog. That is task 04.
- Do not build dam ids, attribute corrections or years. They are in the parcel's Deferred section.
- Do not build or push a new image, and do not add a GitHub workflow that starts on push.

## Done when

- The v3 seed, the `dams` v3 sprout with its VRT and STAC files, and `water/2026-10/v3/water.pmtiles` exist. The archive has the immutable cache header and answers 206 with CORS.
- Makhohlola Dam and Silolweni Dam show their water, Mtshawu Dam's card is named, Lake Victoria shows as a lake with Owen Falls drawn, and the window checks are explained.
- `water/README.md` holds the run records and costs, and `docs/pipelines.md` names the v3 objects. No virtual machine is left running, and the scratch is deleted.
- `python -m pytest` passes in `cookbook`, `water` and `energy`, each run on its own.
- There is one pull request into `main` in naturewatch-analysis and one into `develop` here with this file. Each links the other. Claude merges neither.

## How to work

Read `../naturewatch-analysis/CLAUDE.md` first. Branch `data/task-03c-water-named-dams` from `main` there, and use the analysis venv. Approving this file approves the three Kruger pilots, expected to cost under $0.05 together, the laptop word count, which reads only the name, class and bbox columns of Overture `base/water` from its public bucket at no charge, and the laptop check from the window reads already on disk. Write the full-run cost and stop before the full jobs. Do this task only. Do not commit secrets. Do not add AI or tool attribution.
