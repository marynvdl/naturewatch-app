-- Stats Ledger task 07: the dominant-pressure sprouts and stats.
-- naturewatch-analysis stats/run.py --columns pressure writes the rows and sets the
-- selections. Nothing here changes what the app shows until that run is loaded.
--
-- One sprout a year, each a band of sprouts/pressure/2015-2025/v1/. A pixel takes the
-- first class present in this order: built, mines, oil and gas sites, power sites, dams,
-- roads, railways, power lines, pipelines, water works, cropland, tree loss. A pixel with
-- none of them is Old-growth on land and water on Hansen's water. The run stores only
-- the non-zero values: a counted place with no row for a class and year has 0 km2 of it.

-- The sprouts ------------------------------------------------------------------------

insert into public.sprouts (id, title, period_start, period_end, stac_href)
select
  format('pressure-%s-v1', year),
  format('Dominant pressure %s', year),
  make_date(year, 1, 1),
  make_date(year, 12, 31),
  'gs://nature-watch-bucket/sprouts/pressure/2015-2025/v1/collection.json'
from generate_series(2015, 2025) as year;

-- Every source of the inputs: cropland, buildings, mines, oil and gas, the Overture
-- layers, the dams and their year registers, and Hansen for tree loss, land and water.
insert into public.sprout_sources (sprout_id, source_id)
select format('pressure-%s-v1', year), source_id
from generate_series(2015, 2025) as year
cross join (values
  ('glad-annual-cropland'),
  ('google-open-buildings-temporal'),
  ('microsoft-tempo'),
  ('tang-werner-mines'),
  ('xu-surface-mining'),
  ('ogim'),
  ('gem-oil-infrastructure'),
  ('gem-gas-infrastructure'),
  ('openstreetmap'),
  ('global-dam-watch'),
  ('usace-nid'),
  ('nve-dams'),
  ('dws-registered-dams'),
  ('hansen-gfc')
) as sources (source_id);

-- The stats --------------------------------------------------------------------------

insert into public.stats (id, title, unit, denominator_stat_id, description)
select
  format('dominant_%s_area', class),
  format('Dominant pressure: %s', title),
  'km2',
  null,
  format('Area, in km2, of the pixels whose dominant pressure in the period''s year is %s: %s %s',
         title, what, 'A pixel takes the first class present in this order: built, mines, oil and gas sites, power sites, dams, roads, railways, power lines, pipelines, water works, cropland, tree loss; with none of them it is Old-growth on land and water on water. A place the run counted with no row for this class and year has 0 km2 of it.')
from (values
  ('built', 'built',
   '1st in the order. A building share of at least 0.2 in Buildings 2023, counted in every year.'),
  ('mines', 'mines',
   '2nd in the order. A mine or quarry footprint, from its first year where a source dates it and in every year where none does, with the approved mines corrections of each year.'),
  ('oil_gas_sites', 'oil and gas sites',
   '3rd in the order. An oil or gas well or facility, from its first year where dated, in every year where not.'),
  ('power_sites', 'power sites',
   '4th in the order. A power plant, substation or other power site of the 2026 Overture release, counted in every year.'),
  ('dams', 'dams',
   '5th in the order. A dam or its reservoir, from the dam''s year in the dam records, in every year where undated.'),
  ('roads', 'roads',
   '6th in the order. A road of any level in the 2026 Overture release, counted in every year.'),
  ('railways', 'railways',
   '7th in the order. A railway of any status in the 2026 Overture release, counted in every year.'),
  ('power_lines', 'power lines',
   '8th in the order. A power line of any voltage in the 2026 Overture release, counted in every year.'),
  ('pipelines', 'pipelines',
   '9th in the order. An oil or gas pipeline, from its first year where dated, in every year where not.'),
  ('water_works', 'water works',
   '10th in the order. A canal, weir, water pipeline or wastewater works in the 2026 Overture release, counted in every year.'),
  ('cropland', 'cropland',
   '11th in the order. Cropland in the year''s GLAD map, after its approved remove corrections; 2025 carries 2024.'),
  ('tree_loss', 'tree loss',
   '12th in the order. Hansen tree cover loss in any year from 2001 to the period''s year, where tree cover in 2000 was at least 10 percent.'),
  ('water', 'water',
   'Hansen water with none of the pressures.'),
  ('none', 'Old-growth',
   'Hansen land with none of the pressures.')
) as classes (class, title, what);
