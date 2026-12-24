# Data notes

What each published layer shows, and where that reading stops. How to use the controls is in [Using the map](using-the-map.md). Database tables, object paths, and how the app requests tiles are in the [blueprint](../blueprint.md). Transformations, scripts, and run cost are in [docs/pipelines.md](https://github.com/marynvdl/naturewatch-analysis/blob/main/docs/pipelines.md) in marynvdl/naturewatch-analysis.

Years and tile addresses below are what the map catalogue publishes.

## Fire

**Source.** NASA FIRMS.

**Unit.** Count of 14-day windows with a detection, drawn as squares about 1 km across. Display tiles are zooms 0–9. Closer zoom still shows those 1 km squares.

**Coverage.** Africa, Madagascar, and part of the western Indian Ocean. Some of that area is mostly sea. This is not a global layer.

**Calendar.** Windows start on 1 January and repeat every 14 days through 31 December, which is 27 windows. The last window includes about 13 days of the next January. A square can therefore reach 27, and 27 is shown in the same dark red as the top of the legend.

**Missing data.** A transparent square means the count was 0 (no detection in those windows), not “unknown”.

**Limitation.** Repeated detections are not the same as a measured burned area, and they do not identify a cause.

Years 2016–2024 were produced by an earlier method than the current export. FIRMS is sometimes reprocessed, so a later export of an old year can differ. The count, the grid, and the tile build are in [docs/pipelines.md](https://github.com/marynvdl/naturewatch-analysis/blob/main/docs/pipelines.md) in marynvdl/naturewatch-analysis.

## Tree loss

**Source.** UMD GLAD tree cover loss, version string `v1.13` in the tile URL, served by Global Forest Watch. This app does not build these tiles.

**Unit.** Cumulative loss from 2001 through the year in the tile query (`start_year=2001`, `end_year` set to the timeline year, or to the fallback year).

**Years in the catalog.** 2015–2025. The catalog text says version 1.13 adds 2025 and revises earlier years. That sentence is stored in the app; this repository does not contain the GLAD changelog.

**Not verified here.** An older About text said the map keeps only places with tree cover above 30%. The tile URL has no density parameter. Whether version 1.13 is already filtered that way has to be confirmed against Global Forest Watch, not against this code.

## Tree height

**Source.** University of Maryland GLAD tree cover height for 2020, dataset `umd_tree_cover_height_2020`, version `v2022`, served by Global Forest Watch. Checked against the [GFW Data API](https://data-api.globalforestwatch.org/dataset/umd_tree_cover_height_2020) on 16 October 2026. `v2022` is the version that API marks latest. Global Forest Watch’s own map uses this same dataset and version.

**Tile address.** `https://tiles.globalforestwatch.org/umd_tree_cover_height_2020/v2022/tch_3/{z}/{x}/{y}.png`

The `tch_3` tiles are the published rendering of canopy at least 3 m. The same version also publishes cutoffs at 4, 5, 7, 10, 15 and 20 m. Global Forest Watch’s map opens on the 5 m cutoff and lets the reader change it. This map keeps the 3 m cutoff so the light end of the legend is what is drawn. An older version, `v2022.1`, is still in the API. Its tile caches are not the coloured layer the map serves, so they are not used here.

**Colours.** The PNG tiles already contain the colours. A sample tile is a green ramp, not a single flat green, and not a value a browser style can recolour. The legend on the Global Forest Watch map is pale green at 3 m (`rgb(230, 240, 230)`), mid green at 15 m (`rgb(130, 180, 130)`), and dark green at 30 m (`rgb(0, 102, 0)`).

**Unit.** Metres of estimated canopy height. The source metadata describes a 30 m model calibrated on GEDI relative height at 95%.

**Year.** 2020 only. The dataset also has a 2000 map. This app does not show it. The catalog marks the year `static`, so the timeline does not change the 2020 tiles, including when the selected year is before 2020.

**Coverage.** Global, with prototype data north of 52°N, as stated in the dataset metadata. This is not limited to the Africa blocks used for fire.

**Method note.** The dataset metadata cites Potapov et al. 2021, [doi:10.1016/j.rse.2020.112165](https://doi.org/10.1016/j.rse.2020.112165), and points to the [GLAD 2000–2020 land-cover dataset](https://glad.umd.edu/dataset/GLCLUC2020) for further description. That page says the 2019 canopy-height model was applied to 2000 and 2020. The separate [GLAD 2019 canopy-height page](https://glad.umd.edu/dataset/gedi) is background for the model. It is not the record of this 2020 tile version.

**Licence.** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Attribution is the Potapov et al. 2021 paper and Global Forest Watch as the tile host.

**Limits.** The source says the model can overestimate height on slopes, including in New Zealand and Lesotho, and can mix building height with tree height in cities. It saturates above 30 m, so taller canopy is not separated. Canopy below 3 m is not drawn. Heights are estimates, not a field measurement of every tree.

## Built

**Source named in the catalog.** Google Open Buildings 2.5D Temporal, band `building_presence`, for 2023 (CC BY 4.0), and Microsoft TEMPO 2023 Q4 (CDLA Permissive 2.0) where Google has no data. Google covers Africa, Latin America, and South and South-East Asia. In the Sahara its edge follows Libya's borders, so most of Libya, Arabia, Iran, Central Asia, Europe, North America, and inland Australia are TEMPO.

**Tile address.** One PMTiles archive, `https://storage.googleapis.com/nature-watch-tiles/buildings/2023/v1/buildings.pmtiles`. 512 px tiles, zooms 0–12. A tile with no building is not stored. Beyond zoom 12 the map enlarges zoom 12 with nearest resampling.

**Values.** Each pixel is a palette PNG. Index 0 is nodata and index 1 is no building. Indices 2–8 are seven shades of building share, the fraction of the pixel covered by buildings, stored in the red channel on a 0–255 scale. A quarter covered or more is the darkest shade. The map paints grey (near-black `#070707` on the monochrome basemap, `#ececec` on satellite), faint where the share is small and strong where it is large, at every zoom.

**What is removed.** TEMPO marks faint buildings on empty land. A TEMPO cell is kept only if a cell within 2 km covers at least 0.15 of its area. That removes the haze, and also some small desert villages beyond Google's edge, such as Rebiana in Libya. Google's faint speckle on empty land is removed before the tiles are drawn: a Google cell is drawn only if it covers at least 0.012 of its area and a cell within 2 km covers at least 0.15. Google's value is the mean of its building presence, with no cutoff, so bare rock and other surfaces that Google scores as likely buildings can still show as built where they pass that rule, for example on rock in southern Kruger. Google's own viewer draws presence only from 0.2. A cut at 0.2 was measured and not made, as it costs too much to compute worldwide for now.

**Year.** 2023 only. A later timeline year still requests 2023. A year before 2023 does not request the layer.

## Crops

The map button is Crops. Catalog layer id `cropland`.

**Source named in the catalog.** UMD GLAD annual cropland, https://glad.umd.edu/dataset/annual-croplands, Khan et al. 2026. One map a year, 2015 to 2024, for the world.

The 2015 and 2019 UMD GLAD Global Cropland Expansion tiles at `https://storage.googleapis.com/nature-watch-tiles/crop/{year}/{z}/{x}/{y}.png` are not in the catalog. They are a different product, and the map does not show them.

**Tile address.** One PMTiles archive a year, `https://storage.googleapis.com/nature-watch-tiles/cropland/<year>/v4/cropland.pmtiles`. 512 px tiles, zooms 0–11. A missing tile is empty. Each cell stores how much of it is cropland. Beyond zoom 11 the map enlarges zoom 11 with nearest resampling.

**Values.** Each pixel is a palette PNG. Index 0 is nodata, including ocean and any 10° tile the publisher does not provide. The other indices are eight shades of cropland share, stored in the red channel on a 0–255 scale. The files are not coloured. Below zoom 11 the map paints orange (`#e59139` on the monochrome basemap, bright orange `#f49a3c` on satellite) that is faint where the share is small and strong where it is large. From zoom 11 a cell is solid orange when at least half of it is cropland, and clear otherwise.

**Browser read.** Mapbox asks for each tile with a browser read. The bucket allows the app's own addresses and local development, listed in the [blueprint](../blueprint.md). A response saved before that permission existed is reused for up to an hour and then fails in the console even though a new request would succeed. The catalog tile addresses end in `?v=1` so the map does not reuse those saved responses.

**Year.** Each timeline year from 2015 to 2024 requests its own archive. 2025 requests 2024. From one year to the next the world's cropland grows by 0.2–1.0%, and no 10° tile changed by more than a fifth.

**Corrections.** Inside an approved correction that removes cropland, the tiles are clear in every year the correction covers. The tiles hold the corrections approved when they were built, so a later one shows after the next update of the tiles. The place figures do not include corrections.

**Places.** Stored places are terrestrial conservation areas worldwide with a calculated area of at least 10 km². The Conservation areas list and its boundaries show conservation areas only. They show management units: the areas that manage the ground today. Another legal status on the same ground, such as a Site of Special Scientific Interest inside a national park, can be an additional designation. It is listed on the unit's **Related** tab under **Additional designations**, and search finds it, but the default list and map leave it out. In eastern Central African Republic and in Nord-Ubangi (DR Congo), the units come from two files their publishers allowed Nature Watch to publish: the 2026 land-use plan of Mbomou, Haut-Mbomou, Haute-Kotto and Vakaga, with its national parks, faunal reserves, hunting sectors, village hunting zones and community wildlife areas, and the proposed Nord-Ubangi units of SSD-NUF/ADD-FNU. They replace the WDPCA boundaries of the parks they share, and hide Abumonbazi, André Félix and Avakaba, which they replace. World Heritage Sites, Ramsar sites, UNESCO-MAB biosphere reserves, Natura 2000 and Emerald sites, and a few other regional and biosphere designations are stored as recognitions, 11,480 places on 12 November 2026. The World Heritage (207), Ramsar (1,087), and UNESCO-MAB (220) types are listed and drawn under **More…**. Natura 2000, Emerald, and other regional recognitions have no list. They show only as badges. The 846 terrestrial ecoregions of RESOLVE Ecoregions 2017 (Dinerstein et al. 2017, CC BY 4.0) are listed and drawn under **Ecoregions**. Rock and Ice and the marine ecoregions are not stored. RESOLVE draws small islands coarsely, so an island ecoregion's outline can sit a kilometre or two off the basemap's coastline, as at Aldabra and Amsterdam–Saint Paul. An ecoregion tag on a conservation area's or recognition's profile is a confirmed link: at least 10% of the place lies inside that ecoregion. A place that only touches an ecoregion at its edge has no tag for it, and does not appear on that ecoregion's Related tab. The ecoregion shapes come from a third tile archive, which carries only each ecoregion's size, so ecoregion lists filter and sort by size only. Their fill colours are RESOLVE's own colour for each ecoregion. A recognition's Related tab lists the conservation areas with a confirmed link to it. A badge on a conservation area's profile is a confirmed link: at least 75% of the conservation area lies inside that recognition. Links below 75% are stored as proposed and not shown, so a recognition that covers a smaller share of a park has no badge there. The recognition outlines come from a second tile archive built from the same current boundaries. It carries no cropland figure, so recognition lists filter and sort by size only. Cropland figures for the South Africa places already stored use sprout `cropland-2024-v1` and method `area-weighted-spheroid-v1`. The place page and the map popup show the cropland `area_km2` to two decimal places and `percent` to one. The profile’s Landscape tab shows the area in hectares. The size of the place is a different number, the `area_km2` of its current boundary. The profile’s Overview shows it to two decimal places. The list cards show it in whole square kilometres, or to two decimal places below 100 km². The list’s sort and filter use the same two stored figures. A place with no cropland figure passes the cropland filter only while that range covers 0–100%. The map draws boundaries from a published tile archive that carries each place’s size and cropland percent. It is built from the current boundaries of the published conservation areas, so a merged place draws as the place it was merged into. It also carries each area's role, and the default map leaves out the additional designations by it, so a role changed since the last build shows on the map after the next one. The filter hides a drawn place when the copied fields fall outside the range. The app does not offer a polygon download. An admin can withdraw a place, for example one already captured by other places. A withdrawn place leaves the map, the list, and search, and gets no new facts. Its stored figures and boundary are kept. An admin can correct a place's name, designation, and countries. The profile, the list, and search then show the corrected values, and they can differ from the WDPCA record. Search also finds the place by its WDPCA name. The map's boundary tiles keep the WDPCA name. A place's tagline and description are written by Sooty Earth, not taken from the WDPCA. Links between places are either derived from the boundaries, as the recognition links are, or added by Sooty Earth. Only confirmed links show, as recognition badges and on the Related tab. Proposed, rejected, and retired links are kept but not shown. A place's photographs come from Wikimedia Commons, or were uploaded by Sooty Earth. Each one keeps its creator, its source, and its licence: CC0, public domain, or Creative Commons Attribution or Attribution-ShareAlike, versions 2.0 to 4.0. A Commons photograph is shown from Commons itself, so one deleted there stops showing. Only photographs an admin approved show. For World Heritage Sites and ecoregions, a script suggests up to three photographs each from Wikimedia Commons: the image of the place's Wikidata item, the files in its Commons category, and the results of a Commons search by its name, in that order. An ecoregion is matched to its Wikidata item by its name, and an ecoregion with no match gets the search only. Range maps of ecoregions are left out. Its caption is the first sentence of the Commons description. A suggestion shows only once an admin approves it.

## Transport

The map button is Transport. Catalog layer id `roads`, kept from when the layer held roads only. It draws roads and, above them, railways.

**Source named in the catalog.** Overture Maps transportation, https://docs.overturemaps.org/guides/transportation/, release `2026-10-21.0`. One global snapshot. Overture's roads and railways come from OpenStreetMap, so the layer shows mapped roads and railways, not every one on the ground. Remote tracks and recent logging roads are often missing. Footpaths, cycleways, steps, bridleways and pedestrian streets are left out. Only main-line railways are shown, standard and narrow gauge. Trams, subways, light rail, monorails and funiculars are left out, and so is any part of a line in a tunnel. © OpenStreetMap contributors, Overture Maps Foundation. Licence ODbL.

**Tile address.** Two PMTiles archives: roads at `https://storage.googleapis.com/nature-watch-tiles/roads/2026-10/v1/roads.pmtiles`, and railways at `https://storage.googleapis.com/nature-watch-tiles/railways/2026-10/v1/railways.pmtiles`. Both have 512 px tiles, zooms 0–11. A missing tile has no road or no railway. Beyond zoom 11 the map enlarges zoom 11 with nearest resampling, so roads and railways become blocks of cells about 28 m wide.

**Values.** Each pixel is a palette PNG, index 0 transparent, with the value in the red channel. The files are not coloured. A cell of about 28 m is a road cell when a road touches it.

- Below zoom 11 a pixel holds the share of its cells that are road cells, in eight shades. The darkest shade means a quarter or more. The map paints charcoal (`#2f2f2f` on the monochrome basemap, light grey `#f0f0f0` on satellite), faint where roads are sparse and strong where they are dense. Any road keeps at least the faintest shade.
- From zoom 11 a pixel holds the most important road in it and that road's surface. Darker is a bigger road: major (motorway, trunk), main (primary, secondary, tertiary), minor (residential, service, and unclassified roads that are paved), and track (tracks, and unclassified roads that are unpaved or have no surface). Unpaved roads are fainter than paved ones, and roads with no known surface sit between.
- A railway pixel holds the status of the line and how dense the rail is under it, at every zoom: red = status × 16 + shade. The status is the highest under the pixel: 3 working, 2 disused (track still in place), 1 abandoned (the embankment or cutting is left). Lines under construction count as working. The shade is 1 to 8, the share of the pixel's cells that are rail cells, darkest at a tenth or more. At zoom 11 it is always 8. The map paints rail black on the monochrome basemap and white on satellite, above the roads, stronger where rail is dense. Disused lines are fainter than working ones, and abandoned lines fainter still.

**Year.** Listed as 2025, the last timeline year, although the release is from October 2026. A year before 2025 does not request the layer.

## Energy

The map button is Energy. Catalog layer id `energy`.

**Source named in the catalog.** Overture Maps base, infrastructure, https://docs.overturemaps.org/guides/base/, release `2026-10-21.0`. One global snapshot. Overture's infrastructure comes from OpenStreetMap, so the layer shows mapped power lines and sites, not every one on the ground. Africa and much of Asia map fewer distribution lines than Europe. Underground, underwater and indoor lines are left out, and a cable is drawn only when it is overhead. Rooftop solar and solar panels mapped as points are left out. © OpenStreetMap contributors, Overture Maps Foundation. Licence ODbL.

**Tile addresses.** Two PMTiles archives, drawn together.

- Power lines: `https://storage.googleapis.com/nature-watch-tiles/energy/2026-10/v1/power-lines.pmtiles`. 512 px palette PNGs, zooms 0–11, index 0 transparent, the value in the red channel. Below zoom 11 a pixel holds the share of its cells of about 28 m that a line touches, in eight shades. The darkest shade means a tenth or more. From zoom 11 a pixel holds the highest voltage class of the lines in it: distribution (under 50 kV), sub-transmission (50–200 kV), transmission (200–330 kV), and extra-high (330 kV and up). A line without a voltage counts as sub-transmission when tagged a power line, and distribution when tagged a minor line. The map paints brown (`#7a4a1e` on the monochrome basemap, light tan `#e8cfa8` on satellite), darker for higher voltage. Beyond zoom 11 the map enlarges zoom 11 with nearest resampling.
- Power sites: `https://storage.googleapis.com/nature-watch-tiles/energy/2026-10/v1/power-sites.pmtiles`. Vector tiles, layer `sites`, zooms 2–14. Plants, generators such as wind turbines and hydro units, and substations from 100 m². To zoom 9 each site is a dot of 2 px radius in its group's colour. Dots within about 4 px merge, and a merged dot takes the colour of the dirtiest group among its sites. From zoom 10 each site is its shape, a fill with no outline, or a dot for a site mapped as a point.

**Groups.** A site's group comes from its `plant:source` or `generator:source` tag. A site with several sources takes the first in this order, so the dirtiest wins. The map colours them coal `#111111`, oil and gas `#404040`, nuclear `#707070`, bioenergy and waste `#9a9a9a`, hydro `#1f4e79`, wind `#4a86c5`, solar `#d19a00`, and other, storage and substations `#c4c4c4`. A wind farm shows by its turbines and by its outline.

**Kinds.** The layer's settings card has a Power lines toggle first, which hides the brown shade and keeps the sites, then a toggle per colour: coal, oil and gas, nuclear, bioenergy and waste, hydro, wind, solar, and other, storage and substations together. A kind that is off is hidden. A merged dot stays while it holds a kind that is on, in the colour of the first such kind in the order above. The choice lasts until the page is reloaded.

**Site card.** From zoom 10, where a site mapped as a point grows from 4 to 7 px radius at zoom 14, a click on or within a few pixels of a site shows its name, group, operator, source, method, output, voltage, start date and area, where OpenStreetMap records them, with a link to the OpenStreetMap feature.

**Year.** Listed as 2025, the last timeline year, although the release is from October 2026. A year before 2025 does not request the layer.

## Dams

The map button is Dams. Catalog layer id `water`.

**Sources named in the catalog.** Global Dam Watch v1.0 (Lehner et al. 2024), https://www.globaldamwatch.org/, licence CC BY 4.0, for 41,145 dams and 35,295 reservoir outlines with their name, river, year built, height, capacity, power and main use. Overture Maps base, water and infrastructure, https://docs.overturemaps.org/guides/base/, release `2026-10-21.0`, for OpenStreetMap dams, reservoirs, canals, weirs, water pipelines and wastewater ponds. One global snapshot. © OpenStreetMap contributors, Overture Maps Foundation. Licence ODbL.

**Sources of the year and details.** South Africa's List of Registered Dams (July 2025, no licence stated), the US National Inventory of Dams (public domain), Norway's NVE dams (NLOD 1.0) and Wikidata (CC0) add years, names, sizes, uses and owners to the two sources above. Years checked by Nature Watch come first, each linked to the page it was checked against, then the registers, Global Dam Watch, OpenStreetMap and Wikidata. A register's details are used only where its dam's name, size and place fit. Names come from Global Dam Watch first, and in South Africa from OpenStreetMap.

**What counts.** Every Global Dam Watch dam and reservoir and every OpenStreetMap dam, with no size floor. A reservoir is water tagged as one, water an OpenStreetMap dam touches (up to 10 km², or any size when named as a reservoir), or water named as a dam or reservoir even where no wall is mapped. Natural lakes that a dam controls, such as Lake Victoria, are drawn as lakes, not reservoirs. An OpenStreetMap dam within about 1 km of a Global Dam Watch dam is the same dam. Canals include irrigation canals. Ditches and drains are left out, and so are pipelines without a tag saying they carry water. Wastewater ponds stand in for treatment works. Small dams are often unmapped in OpenStreetMap.

**Tile address.** One vector PMTiles archive, `https://storage.googleapis.com/nature-watch-tiles/water/2026-10/v6/water.pmtiles`, zooms 2–13, with layers `dams`, `reservoirs` and `works`. Every dam has one dot: Global Dam Watch dams from zoom 2, the rest from zoom 8. The dot is 1.5 px in radius to zoom 9 and grows to 4 px at zoom 13. From zoom 10 the dam's wall is drawn too, and the dot goes once the reservoir is big enough to see. Reservoirs show at every zoom and works from zoom 6. Beyond zoom 13 the map enlarges zoom 13.

**Colour.** Every kind is one blue, `#3182bd`, on both basemaps, with no outline. Kinds are told apart by shape: dots and walls are dams, filled areas are reservoirs and wastewater ponds, and lines are canals, weirs and water pipelines.

**Kinds.** The layer's settings card has a toggle per kind: dams, reservoirs, canals, weirs, water pipelines and wastewater ponds. A kind that is off is hidden. The choice lasts until the page is reloaded.

**Card.** At any zoom, a click on a dam's dot, wall or reservoir opens the same card. Below zoom 10 a click counts within 3 pixels, and the nearest dot wins. The card shows when the dam was built, the source of the year with a link, whether it blocks the river, and, where a source records them, up to three other names, river, country, height, capacity, reservoir area, power, main use, operator, owner and the Wikipedia article. 254,850 of the 1,340,798 dams have a name, a year or Global Dam Watch details. The rest show only the barrier, the reservoir area and a link to OpenStreetMap. From zoom 10, a click on a water work shows its kind, name, operator, usage and location.

**River barrier.** "Partial" lets the river flow past: a Global Dam Watch lock or low permeable dam. "None" is a Global Dam Watch dam that stands off the river. "Full" is any other Global Dam Watch dam, or a dam with a mapped wall. About 72% of dams are "Not known".

**Corrections.** A correction on Dams names the kind it is about, reservoir, dam, canal, weir, water pipeline or wastewater pond, on Remove here and on Add here.

**Year.** Listed for every timeline year from 2015 to 2025. The map hides the dams built after the timeline year. 72,008 dams have a year, and 748 of them were built from 2016 to 2025. Dams without a year, dams known only to be built before a year, and all water works show in every year.

## Mines

The map button is Mines. Catalog layer id `mines`.

**Sources named in the catalog.** Tang and Werner 2023, Global mining footprint, https://doi.org/10.5281/zenodo.7894216, licence CC BY 4.0: 74,548 outlines drawn from high-resolution imagery around pits, dumps and plant. Xu et al. 2026, Global surface mining and land reclamation 1985–2022, version 3, https://doi.org/10.5281/zenodo.22922125, licence CC BY 4.0: 74,726 outlines mapped from Landsat, with the damaged area of each by year. Overture Maps base, land use, https://docs.overturemaps.org/guides/base/, release `2026-10-21.0`: every OpenStreetMap quarry and landfill, the only source of mines opened after 2022. © OpenStreetMap contributors, Overture Maps Foundation. Licence ODbL.

**What counts.** Open pits, waste rock dumps, tailings dams, leach pads and plant, and every OpenStreetMap quarry and landfill. OpenStreetMap mappers tag open pits as quarries too. A landfill is mine waste or power-station ash when its tags or name say so, and otherwise a landfill, municipal tips included. Xu et al. draw whole concessions at some mines, such as around Kolwezi, and leave out some working ones. Maus et al. 2022 was compared and left out.

**Tile address.** One vector PMTiles archive, `https://storage.googleapis.com/nature-watch-tiles/mines/2026-10/v1/mines.pmtiles`, layer `mines`, zooms 2–13. Overlapping footprints are merged into one mine, so each place is drawn once. To zoom 7 a mine is a dot of 1.5 px radius. From zoom 8 it is its outline, split into parts by first year and kind: a dump inside a mine outline is its own part. Beyond zoom 13 the map enlarges zoom 13.

**Colour.** Every kind is one rust red, `#9c3d26` on the monochrome basemap and `#e8866a` on satellite, with no outline.

**Kinds.** The layer's settings card has a toggle per kind: mines, quarries, mine waste, ash dumps and landfills. A part takes the first of these that covers it, in the order mine waste, ash, mine, quarry, landfill, so a quarry inside a satellite mine outline counts as a mine. A dot takes the kind of its mine's largest part. A kind that is off is hidden. The choice lasts until the page is reloaded.

**Year.** Listed for every timeline year from 2015 to 2025. A Xu et al. outline dates from the first period that holds a tenth of its damaged area; 1990, 1995 and 2000 stand for 1985–1990, 1991–1995 and 1996–2000. A Tang and Werner or OpenStreetMap footprint takes the earliest year of the Xu et al. outlines it meets. The map shows the parts dated up to the timeline year, and every part without a year at every year. A year is when a mine first appeared, not how it grew.

**Card.** From zoom 10, a click on or within a few pixels of a footprint shows its kind, first year (or "Not dated"), the names, operators and resources its footprints record, the mine's merged area in km², and its sources.

**Corrections.** A correction on Mines names the kind it adds, mine, quarry, mine waste, ash dump or landfill, on Add here. Remove here names no kind. The years of an added mine say when it was there.

## Oil and gas

The map button is Oil and gas. Catalog layer id `oil-and-gas`.

**Sources named in the catalog.** Global Energy Monitor, Global Oil Infrastructure Tracker, June 2026, https://globalenergymonitor.org/projects/global-oil-infrastructure-tracker/, and Global Gas Infrastructure Tracker, October 2026, https://globalenergymonitor.org/projects/global-gas-infrastructure-tracker/, licence CC BY 4.0: 6,534 long-distance pipeline segments with name, fuel, status, owner, parent company and start year, and 1,273 LNG terminal units. OGIM v3.1, Environmental Defense Fund and MethaneSAT (O'Brien et al. 2026; Omara et al. 2023), https://doi.org/10.5281/zenodo.24505991, licence CC BY 4.0: pipelines, 4.5 million wells, facilities and gas flares, from government and industry data. Overture Maps base, infrastructure, https://docs.overturemaps.org/guides/base/, release `2026-10-21.0`: OpenStreetMap pipelines. © OpenStreetMap contributors, Overture Maps Foundation. Licence ODbL.

**What counts.** Pipelines: Global Energy Monitor's and OGIM's oil and gas lines, and OpenStreetMap pipelines tagged for oil or gas, or untagged and within 5 km of another oil or gas feature. Where lines of different sources run side by side within 500 m, one is kept, OpenStreetMap's first, then Global Energy Monitor's accurate routes, then OGIM's, then Global Energy Monitor's other routes, and it takes Global Energy Monitor's details. Lines that only cross are kept. Gas distribution mains, water and CO₂ lines are left out. Operating, under construction, idle and mothballed lines are drawn; proposed lines are drawn dashed; shelved, cancelled, retired and abandoned lines are left out. Sites: every OGIM well, abandoned ones included; OGIM refineries, LNG facilities, processing plants, compressor stations, oil terminals, offshore platforms, other stations, injection and disposal sites and tank batteries; OGIM gas flares seen from space; and Global Energy Monitor's LNG terminal units, proposed units drawn as rings. Fields, licence blocks and equipment are left out. OGIM's wells cover 27 countries, 94% of them in the United States and Canada. Its lines are close to the ground where governments publish them, such as Texas, and schematic elsewhere, such as Nigeria.

**Tile address.** One vector PMTiles archive, `https://storage.googleapis.com/nature-watch-tiles/oil-gas/2026-10/v1/oil-gas.pmtiles`, zooms 2–13, with the layers `pipelines`, `sites` and `wells`. Pipelines and sites show from zoom 2, wells from zoom 9. Below zoom 8 the shortest lines and the densest sites are dropped from crowded tiles, and the densest wells at zooms 9–11. Beyond zoom 13 the map enlarges zoom 13.

**Colour.** Every kind is one slate, `#3e5566` on the monochrome basemap and `#c9d6df` on satellite, with no outline. Sites are points of 1 px at zoom 2, 1.5 px at zoom 9, 3 px at zoom 10 and 6 px at zoom 14.

**Kinds.** The layer's settings card has four toggles: pipelines, flares, facilities and wells. Every facility kind is one toggle. A kind that is off is hidden. The choice lasts until the page is reloaded.

**Year.** Listed for every timeline year from 2015 to 2025. A pipeline dates from Global Energy Monitor's start year or OGIM's install date, a well from its spud date or else its completion date, a facility from its install date or Global Energy Monitor's start year, and a flare from its first year of flaring from 2012. The map shows the features dated up to the timeline year, and every feature without a year at every year.

**Card.** From zoom 10, a click on or within a few pixels of a feature shows its card. A pipeline's shows its name, use (long-distance, gathering or other), what it carries, status, owner, parent company, start year (or "Not dated") and source. A site's shows its name, kind, status, operator, owner, first year and source. A well's shows its name, status, operator and spud year.

**Corrections.** A correction on Oil and gas names the kind it is about, pipeline, well, flare or facility, on Remove here and on Add here.

## Place stats

The Landscape tab of a place profile shows these. Each place is counted once for every layer below, inside its current boundary. The tab shows the figures in hectares. The count adds up the area of the layer's pixels inside the place on the WGS84 spheroid, and a pixel the boundary crosses counts by the part inside. Ground that two places share counts in both. Only places under the boundary vertex cap are counted; the larger ones, mostly ecoregions, say the landscape has not been calculated.

**Layers counted.** GLAD annual cropland for each year 2015–2024, with the approved cropland corrections. Buildings 2023, the cleaned Built layer. Overture release 2026-10-21.0 roads, railways, power lines, power sites, and water works. Dams and reservoirs from Global Dam Watch and Overture. Mines from Tang and Werner 2023, Xu et al. 2026, and Overture, with the approved mines corrections. Pipelines and oil and gas sites from Global Energy Monitor, OGIM, and Overture. Tree loss from Hansen et al. Global Forest Change GFC-2025-v1.13.

**Lines and points are areas.** A road, a power line, or a well marks the pixels it is drawn on, about 28 m wide. Its figure is the ground of those pixels, not a length or a number of sites. Two roads side by side, or two wells in one pixel, count once. A site drawn as an outline, such as a solar farm or a reservoir, counts its outline's area.

**Shares.** Cropland's share is of the ground the cropland layer covers in the place, leaving out nodata. Built's is of the ground the Buildings layer covers. Every other share is of the place's area. Pressures overlap, such as a road through cropland, so the shares do not add up to the part of a place under pressure.

**Tree loss** counts pixels where tree cover was at least 10% in 2000 and loss is mapped in that year. It is mapped loss, not an area estimate: the publisher's maps are not adjusted for their errors. The Tree loss layer on the map is Global Forest Watch's tiles of the same release.

**Years.** Cropland has a figure for each year 2015–2024, and Tree loss for each year 2001–2025. Its line adds them up, so each year is the loss since 2001. The others are one snapshot each: Buildings 2023, and the other layers their source releases up to October 2026. A year after the last stored one shows the last one.

**First pressure (All).** Pressures overlap, so each pixel is given only its first pressure, for each year 2015–2025. The order is built, mines, oil and gas sites, power sites, dams and reservoirs, roads, railways, power lines, pipelines, water works, cropland, then tree loss since 2001. A pixel with none of them, on land or on Hansen's water, is Intact. These parts add up to the ground of the place where Hansen has data. Hansen has no land data over the high Arctic and many remote oceanic islands, such as the Azores, Greenland and most Pacific islands. Where its data covers less than 90% of a place, Intact is the place's area less the pressures, so sea inside the boundary counts as Intact, and tree loss is not mapped there. The Landscape tab says so under the chart. Built counts a pixel with a building share of at least 0.2, the map's floor, so its first-pressure figure can differ from Built's own row. Mines, oil and gas sites, pipelines, and dams count from their own year where a source dates them. Built (2023), the Overture layers (2026) and cropland in 2025 (2024) come from one year and are carried into the others. Intact here only means none of these pressures is mapped. It is not a measure of how intact the land is.

## Layers that are not data

All, bare ground, and rivers have status `coming-soon`. Bare ground’s tile URL points at `built/2022`. Rivers and All point at a Stamen watercolor basemap. Those URLs are placeholders.
