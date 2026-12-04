# Parcel: Water

The second [Threat Layers](threat-layers.md) parcel. One Water layer in the Pressures group shows dams with their reservoirs, and water works: canals, weirs, water pipelines and wastewater ponds. It replaces the Dams layer, which draws an unsourced Mapbox tileset ([data.md](../user/data.md#dams)).

*Started 27 November 2026 as notes. Defined 2 December 2026, after [Energy](../archive/parcels/energy.md).*

## Goal

A person can turn on Water and see dams, the reservoirs behind them, and canals, weirs, water pipelines and wastewater ponds. Clicking a dam shows its name, river, year, height and main use, where the data records them. Clicking a water work shows its kind, name and operator. The layer names its sources, releases and attribution.

Each kind has a sprout, so the ledger and the pressure sandbox read flooded land and water works separately.

## Sources

- **Global Dam Watch v1.0** (CC BY 4.0, figshare, July 2024) for dams and reservoirs: 41,145 dams and 35,295 reservoir polygons with name, river, year, height, capacity, power and main use. It holds GRanD and GOODD, which are no longer updated outside it.
- **Overture `base/infrastructure`** (OpenStreetMap, ODbL), release `2026-10-21.0`, read from the Energy seed at `gs://nature-watch-bucket/seeds/infrastructure/overture/2026-10-21.0/`: dams, weirs and pipelines.
- **Overture `base/water`**, the same release, for reservoirs, canals and wastewater ponds, which are not in infrastructure. Task 02 writes a seed of its kept rows.

Task 01 found no treatment plants or pumping stations in infrastructure, land use or the raw tags.

## Design

The shared design is in [Threat Layers](threat-layers.md#shared-design). For Water:

- **Sprouts.** `dams`, `kind` 1 reservoir, 2 dam: the cells inside a reservoir, and the cells a dam line touches or a dam point falls in. `water-works`, `kind` 1 canal, 2 weir, 3 pipeline, 4 wastewater.
- **Every dam is kept.** Every Global Dam Watch dam and reservoir, every OpenStreetMap dam, and every OpenStreetMap reservoir that does not meet a Global Dam Watch reservoir, with no size floor. On 2 December 2026 the user chose this because small dams still change a stream. An OpenStreetMap dam within about 1 km of a Global Dam Watch dam is the same dam: its line is drawn, and its name goes first on the Global Dam Watch card, which keeps old names such as Hendrik Verwoerd for Gariep.
- **Water works.** Canals, irrigation canals included. Ditches and drains are left out, because many are streams. Water pipelines are kept even when buried; untagged pipelines are left out, since they may carry oil or gas. Wastewater ponds stand in for treatment works.
- **Tiles.** One vector archive, `water.pmtiles`, zooms 2–13, with layers `dams`, `reservoirs` and `works`. Dams are dots to zoom 9, Global Dam Watch from zoom 2 and OpenStreetMap from zoom 7, then shapes. Reservoirs show at every zoom, works from zoom 6. Cards start at zoom 10.
- **Map.** One Water toggle with id `water`. The Dams entry and its `dam-test-tiles` source are removed. Paint follows the Energy rule of few hues told apart by shade and no outlines: blues for water, distinct from Energy's hydro blue where the two show together.

## Deferred

- **Rivers.** River fragmentation and flow, from free-flowing rivers data, in a later parcel that replaces the Rivers placeholder.
- **Treatment plants and pumping stations** from Overture buildings or another source. Task 01 found them neither in `base/infrastructure` nor in land use.
- **Dam ids and attribute corrections.** A dam is one thing with a name, a start year and an end year; its wall, reservoir and point are its shapes. Its id is the `gdw_id`, else the OpenStreetMap id of its wall, else that of its reservoir. A small Supabase table would hold reviewed attribute corrections by layer and dam id (`start_year`, `end_year`, `name`), applied at the next tile build, while the dams themselves stay in the seeds. An end year would leave the dam out of later years. Polygon corrections in `layer_corrections` still cover whole areas.
- **Dam years.** Sources in order: Wikidata (`inception`, CC0, matched by place and name) and Wikipedia's dam lists; national registers, starting with South Africa's List of Registered Dams; a web search by an AI model for named dams still without a year, as suggestions with a source link that a person reviews; and the JRC Global Surface Water history (first year with water, from 1984) only for what remains. Global Dam Watch has a year for 15,229 of its 41,145 dams; OpenStreetMap `start_date` is rare (4 of 2,261 dams in Kruger). Global Dam Watch also has `REM_YEAR` and `TIMELINE` (Removed, Destroyed, Replaced) for a few dozen dams, a first source of end years.
- **Sharper reservoir outlines.** A Global Dam Watch reservoir outline is coarser than the OpenStreetMap one over the same water, and the OpenStreetMap one is dropped. Prefer it where they overlap, if the map shows the difference.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop` in naturewatch-app, or into `main` in naturewatch-analysis. Task files are written when a task starts.

- [x] [Task 01 — Water: recipes and sample](../archive/tasks/task-01-water-recipes-and-sample.md) — naturewatch-analysis
  - *Goal:* Compare the dam datasets and their licences. Check Overture land use for treatment plants and pumping stations. Add the `dams` and `water-works` recipes. On the laptop, build a sample from the Energy seed and the chosen dam dataset for two windows, such as the Karoo with its farm dams and one river basin with large hydropower dams. Check the sample against imagery and choose the tiles and zooms. Write the expected global cost and stop for approval.
- [x] [Task 02 — Water: global sprouts](../archive/tasks/task-02-water-global-sprouts.md) — naturewatch-analysis
  - *Goal:* After approval, write the `base/water` seed and the Global Dam Watch seed, then both sprouts with their VRT and STAC files, on Batch as task 01 prices it. Check the sample windows against task 01. Record the run cost.
- [x] [Task 03 — Water: PMTiles](../archive/tasks/task-03-water-pmtiles.md) — naturewatch-analysis
  - *Goal:* After approval, build the archive, verify it, upload them with the immutable cache header, and record the run cost.
- [x] [Task 03b — Water: reservoirs behind dams](../archive/tasks/task-03b-water-reservoirs-behind-dams.md) — naturewatch-analysis
  - *Goal:* Count as a reservoir every OpenStreetMap water polygon, pond or lake that an OpenStreetMap dam touches, besides the tagged reservoirs, leaving rivers out. After the first sprout made the Caspian and the Great Lakes reservoirs, the user capped this on 3 December 2026 at 10 km², except for polygons named as reservoirs. The user chose this on 3 December 2026, after the archive showed Kruger dams without water behind them: OpenStreetMap tags Jones-se-Dam and Mlondozi Dam only `natural=water`, and in Kruger 212 of 281 dams touch only such polygons. Also, as the user chose the same day, draw each Global Dam Watch card once:
    - Where a dam has a reservoir, the reservoir polygon carries the full card, including the OpenStreetMap name.
    - The dam point is only an unlabelled dot to zoom 9, and is not drawn from zoom 10.
    - The 5,850 dams without a reservoir carry their card on the matched OpenStreetMap wall, or on the point where there is no wall.

    Rewrite the water seed, rerun the `dams` sprout, and publish the archive as `water/2026-10/v2/`, with a pilot and cost approval first.
- [x] [Task 03c — Water: dams named but not walled](../archive/tasks/task-03c-water-named-dams.md) — naturewatch-analysis
  - *Goal:* Count as a reservoir every OpenStreetMap water polygon, pond or lake named as a dam or reservoir, with or without a mapped wall, and give a Global Dam Watch reservoir without a name the OpenStreetMap name it covers. The user chose this on 4 December 2026, after Makhohlola Dam and Silolweni Dam in Kruger were missing from v2. Waterholes stay out. Also draw the natural lakes that Global Dam Watch marks as controlled by a dam (`LAKE_CTRL = Yes`, such as Lake Victoria) as lakes, unless OpenStreetMap tags most of one as a reservoir or it is named as one. Give every dam and reservoir a name where its wall or water has one. Publish the archive as `water/2026-10/v3/`, with a pilot and cost approval first.
- [ ] [Task 04 — Water on the map](../tasks/task-04-water-on-the-map.md) — naturewatch-app
  - *Goal:* Replace the Dams entry with the Water layer in `layers.json`, with the feature card and a `corrections` block, and update `docs/user/data.md` and `docs/blueprint.md`. Run the catalog tests and a browser check.

## Done when

A person can turn on Water and see dams, reservoirs and water works, and can click any of them for details. The Dams layer and its unsourced tileset are gone. The layer names its sources and attribution. Both sprouts have their STAC files for the ledger. The sample was approved before the global runs. Costs are in the step READMEs in naturewatch-analysis. The catalog tests pass. No production deploy.
