import { catalog } from '@/catalog';
import { placesClient } from '@/places/api';

/** One stored stat of a place, from `place_stats_preferred`. */
export interface PlaceStatRow {
  statId: string;
  /** The year of `period_start`. */
  year: number;
  /** km², or percent for `crops_percent`. */
  value: number;
  sproutId: string;
  methodId: string;
}

/** A sprout the place's stats were counted from, with its sources. */
export interface StatSprout {
  id: string;
  title: string;
  sources: { title: string; publisher: string | null; url: string | null }[];
}

export type PlaceStatsResult =
  | { status: 'ok'; rows: PlaceStatRow[]; sprouts: StatSprout[] }
  | { status: 'unconfigured' | 'error' };

/**
 * Every selected stat of a place, and the sprouts they were counted from.
 * @param placeId - `places.id`.
 * @returns The rows and the sprouts, or why they could not be read.
 */
export async function loadPlaceStats(
  placeId: string
): Promise<PlaceStatsResult> {
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data, error } = await supabase
    .from('place_stats_preferred')
    .select('stat_id, period_start, value, sprout_id, stat_method_id')
    .eq('place_id', placeId);
  if (error) return { status: 'error' };
  const rows = (
    (data ?? []) as {
      stat_id: string;
      period_start: string;
      value: number;
      sprout_id: string;
      stat_method_id: string;
    }[]
  ).map(row => ({
    statId: row.stat_id,
    year: Number(row.period_start.slice(0, 4)),
    value: Number(row.value),
    sproutId: row.sprout_id,
    methodId: row.stat_method_id,
  }));
  const ids = [...new Set(rows.map(row => row.sproutId))];
  if (!ids.length) return { status: 'ok', rows, sprouts: [] };
  const { data: sproutData, error: sproutError } = await supabase
    .from('sprouts')
    .select('id, title, sprout_sources(sources(title, publisher, url))')
    .in('id', ids);
  if (sproutError) return { status: 'error' };
  const sprouts = (
    (sproutData ?? []) as unknown as {
      id: string;
      title: string;
      sprout_sources: {
        sources: {
          title: string;
          publisher: string | null;
          url: string | null;
        } | null;
      }[];
    }[]
  ).map(sprout => ({
    id: sprout.id,
    title: sprout.title,
    sources: (sprout.sprout_sources ?? [])
      .map(link => link.sources)
      .filter((source): source is NonNullable<typeof source> => !!source),
  }));
  return { status: 'ok', rows, sprouts };
}

/** A kind of a theme, such as tracks of roads. */
export interface StatKind {
  id: string;
  label: string;
  km2: number;
}

/** One year of a series. A year with no value takes the year before it. */
export interface StatYear {
  year: number;
  km2: number;
  /** Percent of the place, when known. */
  share: number | null;
  /** The year the value comes from, when it is not this year. */
  carriedFrom: number | null;
}

/** One row of the Landscape tab: a theme's total, share, kinds and years. */
export interface StatTheme {
  id: string;
  label: string;
  km2: number;
  /** Percent of the place, when known. */
  share: number | null;
  /** The kinds that are not 0, in a fixed order. */
  kinds: StatKind[];
  /** km² by year, for a sparkline, when the theme has more than one year. */
  series: StatYear[] | null;
  /** The colour of its part in the All chart. */
  colour: string;
  /** What the sparkline shows, when it is not the row's own figure. */
  seriesNote: string | null;
}

/** The themes under one of the map's Pressures buttons. */
export interface StatSection {
  /** The catalog layer id. */
  id: string;
  label: string;
  /** The map layer's icon name. */
  icon: string | null;
  /** The map layer's name in the Landscape panel, such as Treeloss. */
  title: string;
  themes: StatTheme[];
}

/** A type with years, for the chart's buttons. */
export interface StatChart {
  id: string;
  label: string;
  /** The map's colour for the layer. */
  colour: string;
  years: StatYear[];
}

/** One class within a segment of the All chart, such as roads in Transport. */
export interface DominantClass {
  id: string;
  label: string;
  km2: number;
  /** The year its data comes from, when it is not the bar's year. */
  carriedFrom: number | null;
}

/** One block of a year's bar in the All chart. */
export interface DominantSegment {
  /** A Pressures section id, or `intact`. */
  id: string;
  label: string;
  colour: string;
  /** Whether it is a pressure, not Intact. */
  pressure: boolean;
  km2: number;
  /** Percent of the counted ground. */
  share: number;
  /** Its classes with area. */
  classes: DominantClass[];
  /** The year its data comes from, when every class with area is carried from one year. */
  carriedFrom: number | null;
}

/** One year of the All chart. */
export interface DominantYear {
  year: number;
  /** The counted ground: every class and Intact. */
  totalKm2: number;
  /** The segments with area, biggest first, which is the bottom of the bar. */
  segments: DominantSegment[];
  /** Percent of the ground under a pressure. */
  pressureShare: number;
}

/** One part of the All chart in its legend. */
export interface DominantPart {
  id: string;
  label: string;
  colour: string;
  pressure: boolean;
  /** The map layer's icon name, for a pressure. */
  icon: string | null;
}

/** The All chart: the dominant pressure of each year. */
export interface DominantChart {
  years: DominantYear[];
  /** Intact by year, for its row. */
  intact: StatYear[];
  /** The parts with area in any year, in stack order, for the legend. */
  legend: DominantPart[];
  /** Intact is the place's area less its pressures, where Hansen has no land data. */
  estimated: boolean;
}

/** The Landscape tab of one place. */
export interface PlaceStats {
  sections: StatSection[];
  charts: StatChart[];
  /** Nothing when the place has no dominant-pressure rows. */
  dominant: DominantChart | null;
}

/** A value below this, in km², counts as 0: a pixel is about 0.0008 km². */
const NOTHING_KM2 = 1e-6;

/** The years tree loss is stored for. */
const TREE_LOSS_YEARS = { first: 2001, last: 2025 };

interface ThemeSpec {
  id: string;
  label: string;
  /** A theme with one stat. */
  stat?: string;
  /** A theme summed from its kinds, `<id>_<kind>_area`. */
  kinds?: [string, string][];
  /** Sum the kinds but do not list them under the theme. */
  hideKinds?: boolean;
}

/** The map's Pressures buttons, in order, and the ledger themes under each. */
const SECTIONS: { id: string; label: string; themes: ThemeSpec[] }[] = [
  {
    id: 'built',
    label: 'Built',
    themes: [{ id: 'built', label: 'Built', stat: 'built_area' }],
  },
  {
    id: 'treeloss',
    label: 'Treeloss',
    themes: [{ id: 'tree_loss', label: 'Treeloss', stat: 'tree_loss_area' }],
  },
  {
    id: 'mines',
    label: 'Mines',
    themes: [{ id: 'mines', label: 'Mines', stat: 'mines_area' }],
  },
  {
    id: 'cropland',
    label: 'Crops',
    themes: [{ id: 'crops', label: 'Crops', stat: 'crops_area' }],
  },
  {
    id: 'roads',
    label: 'Transport',
    themes: [
      {
        id: 'roads',
        label: 'Roads',
        hideKinds: true,
        kinds: [
          ['major', 'Major roads'],
          ['main', 'Main roads'],
          ['minor', 'Minor roads'],
          ['track', 'Tracks'],
        ],
      },
      {
        id: 'railways',
        label: 'Railways',
        kinds: [
          ['working', 'Working'],
          ['disused', 'Disused'],
          ['abandoned', 'Abandoned'],
        ],
      },
    ],
  },
  {
    id: 'energy',
    label: 'Energy',
    themes: [
      {
        id: 'power_lines',
        label: 'Power lines',
        kinds: [
          ['extra_high', 'Extra-high voltage'],
          ['transmission', 'Transmission'],
          ['sub_transmission', 'Sub-transmission'],
          ['distribution', 'Distribution'],
        ],
      },
      {
        id: 'power_sites',
        label: 'Power sites',
        kinds: [
          ['coal', 'Coal'],
          ['fossil', 'Oil and gas'],
          ['nuclear', 'Nuclear'],
          ['bio_waste', 'Bioenergy and waste'],
          ['hydro', 'Hydro'],
          ['wind', 'Wind'],
          ['solar', 'Solar'],
          ['storage', 'Storage'],
          ['substation', 'Substations'],
          ['other', 'Other'],
        ],
      },
    ],
  },
  {
    id: 'oil-and-gas',
    label: 'Oil and gas',
    themes: [
      { id: 'pipelines', label: 'Pipelines', stat: 'pipelines_area' },
      {
        id: 'oil_gas_sites',
        label: 'Oil and gas sites',
        kinds: [
          ['well', 'Wells'],
          ['platform', 'Offshore platforms'],
          ['refinery', 'Refineries'],
          ['lng', 'LNG terminals'],
          ['terminal', 'Oil terminals'],
          ['processing', 'Processing plants'],
          ['compressor', 'Compressor stations'],
          ['station', 'Other stations'],
          ['injection', 'Injection or disposal'],
          ['tank_battery', 'Tank batteries'],
          ['flare', 'Flares'],
        ],
      },
    ],
  },
  {
    id: 'water',
    label: 'Dams',
    themes: [
      {
        id: 'dams',
        label: 'Dams and reservoirs',
        kinds: [
          ['reservoir', 'Reservoirs'],
          ['dam', 'Dams'],
        ],
      },
      {
        id: 'water_works',
        label: 'Water works',
        kinds: [
          ['canal', 'Canals'],
          ['weir', 'Weirs'],
          ['pipeline', 'Water pipelines'],
          ['wastewater', 'Wastewater ponds'],
        ],
      },
    ],
  },
];

/** The map's colours on the monochrome basemap (catalog `cropland` and `treeloss`). */
const CROPS_COLOUR = '#e59139';
const TREE_LOSS_COLOUR = '#d487a4';

/** Intact in the All chart, its row, its pills and its token: a muted green. */
export const INTACT_COLOUR = '#a3ad8e';

/** The segment of the All chart that is not a pressure. */
const INTACT = 'intact';

/** The years of the dominant pressure. */
const DOMINANT_YEARS = { first: 2015, last: 2025 };

/**
 * Below this share of the place's area counted by the dominant pressure,
 * Hansen has no land data over most of the place, and Intact is its area less
 * the pressures, as `place_intact_percent` does.
 */
const COUNTED_FLOOR = 0.9;

/**
 * The All chart's segments, each with its dominant-pressure classes
 * (`dominant_<class>_area`). The colours are the map's, with Built and
 * Transport as two greys that can be told apart. A place's bars stack them
 * by size; this order breaks ties. Intact is every pixel with no pressure,
 * open water included, and sums its classes into one.
 */
const DOMINANT_SEGMENTS: {
  id: string;
  label: string;
  colour: string;
  classes: [string, string][];
  /** Sum the classes into one, named as the segment. */
  merge?: boolean;
}[] = [
  {
    id: 'built',
    label: 'Built',
    colour: '#2b2b2b',
    classes: [['built', 'Built']],
  },
  {
    id: 'treeloss',
    label: 'Treeloss',
    colour: TREE_LOSS_COLOUR,
    classes: [['tree_loss', 'Treeloss']],
  },
  {
    id: 'mines',
    label: 'Mines',
    colour: '#9c3d26',
    classes: [['mines', 'Mines']],
  },
  {
    id: 'cropland',
    label: 'Crops',
    colour: CROPS_COLOUR,
    classes: [['cropland', 'Crops']],
  },
  {
    id: 'roads',
    label: 'Transport',
    colour: '#8a8a8a',
    classes: [
      ['roads', 'Roads'],
      ['railways', 'Railways'],
    ],
  },
  {
    id: 'energy',
    label: 'Energy',
    colour: '#7a4a1e',
    classes: [
      ['power_sites', 'Power sites'],
      ['power_lines', 'Power lines'],
    ],
  },
  {
    id: 'water',
    label: 'Dams',
    colour: '#3182bd',
    classes: [
      ['dams', 'Dams and reservoirs'],
      ['water_works', 'Water works'],
    ],
  },
  {
    id: 'oil-and-gas',
    label: 'Oil and gas',
    colour: '#3e5566',
    classes: [
      ['oil_gas_sites', 'Oil and gas sites'],
      ['pipelines', 'Pipelines'],
    ],
  },
  {
    id: INTACT,
    label: 'Intact',
    colour: INTACT_COLOUR,
    classes: [
      ['none', 'No pressure'],
      ['water', 'Water'],
    ],
    merge: true,
  },
];

/** A Pressures section's map icon, from the catalog. */
function sectionIcon(id: string): string | null {
  return catalog.layers.find(layer => layer.id === id)?.display?.icon ?? null;
}

/**
 * The year a class's data comes from in a year of the dominant pressure
 * (recipe `pressure-2015-2025-v1.yaml` in naturewatch-analysis). Built is
 * Buildings 2023 and the Overture layers are the release of October 2026, in
 * every year. Cropland 2025 is 2024. The other classes count from their own
 * year, so they are never carried.
 */
export function classDataYear(classId: string, year: number): number {
  switch (classId) {
    case 'built':
      return 2023;
    case 'roads':
    case 'railways':
    case 'power_lines':
    case 'power_sites':
    case 'water_works':
      return 2026;
    case 'cropland':
      return Math.min(year, 2024);
    default:
      return year;
  }
}

/**
 * The values of one stat by year.
 * @param rows - The place's rows.
 * @param statId - `stats.id`.
 * @returns Value by year.
 */
function byYear(rows: PlaceStatRow[], statId: string): Map<number, number> {
  return new Map(
    rows.filter(row => row.statId === statId).map(row => [row.year, row.value])
  );
}

/**
 * One value a year from `first` to `last`. A year with no value takes the
 * latest year before it. Years before the first value are left out.
 */
export function fillYears(
  values: Map<number, number>,
  first: number,
  last: number,
  share: (year: number, km2: number) => number | null
): StatYear[] {
  const years: StatYear[] = [];
  let from: number | null = null;
  for (let year = first; year <= last; year++) {
    if (values.has(year)) from = year;
    if (from === null) continue;
    const km2 = values.get(from) as number;
    years.push({
      year,
      km2,
      share: share(from, km2),
      carriedFrom: from === year ? null : from,
    });
  }
  return years;
}

/**
 * The All chart: each year's dominant pressure, summed into the map's sections.
 * A class with no row in a year is 0, as the run leaves zero rows out.
 * Where the classes of the latest year add up to less than COUNTED_FLOOR of
 * the place's area, Intact each year is the area less that year's pressures.
 * @param rows - The place's rows.
 * @param areaKm2 - The place's area.
 * @returns Nothing when the place has no dominant-pressure rows.
 */
export function buildDominant(
  rows: PlaceStatRow[],
  areaKm2: number | null = null
): DominantChart | null {
  const values = new Map<string, number>();
  for (const row of rows) {
    const match = row.statId.match(/^dominant_(.+)_area$/);
    if (match) values.set(`${match[1]}|${row.year}`, row.value);
  }
  if (!values.size) return null;
  const yearSum = (year: number, pressures: boolean) => {
    let sum = 0;
    for (const [key, value] of values) {
      const [id, at] = key.split('|');
      if (Number(at) !== year) continue;
      if (!pressures || (id !== 'none' && id !== 'water')) sum += value;
    }
    return sum;
  };
  const estimated =
    !!areaKm2 && yearSum(DOMINANT_YEARS.last, false) < COUNTED_FLOOR * areaKm2;
  if (estimated && areaKm2)
    for (let year = DOMINANT_YEARS.first; year <= DOMINANT_YEARS.last; year++)
      values.set(
        `none|${year}`,
        Math.max(
          areaKm2 - yearSum(year, true) - (values.get(`water|${year}`) ?? 0),
          0
        )
      );
  const parts = (year: number) =>
    DOMINANT_SEGMENTS.map(spec => {
      let classes: DominantClass[] = spec.classes
        .map(([id, label]) => {
          const dataYear = classDataYear(id, year);
          return {
            id,
            label,
            km2: values.get(`${id}|${year}`) ?? 0,
            carriedFrom: dataYear === year ? null : dataYear,
          };
        })
        .filter(item => item.km2 >= NOTHING_KM2);
      if (spec.merge && classes.length)
        classes = [
          {
            id: spec.id,
            label: spec.label,
            km2: classes.reduce((sum, item) => sum + item.km2, 0),
            carriedFrom: null,
          },
        ];
      const carried = [...new Set(classes.map(item => item.carriedFrom))];
      return {
        spec,
        classes,
        km2: classes.reduce((sum, item) => sum + item.km2, 0),
        carriedFrom: carried.length === 1 ? carried[0] : null,
      };
    });
  const perYear: { year: number; parts: ReturnType<typeof parts> }[] = [];
  for (let year = DOMINANT_YEARS.first; year <= DOMINANT_YEARS.last; year++)
    perYear.push({ year, parts: parts(year) });
  // Intact at the bottom, then the pressures by size: the most ground over
  // the years first.
  const totals = new Map<string, number>();
  for (const { parts: list } of perYear)
    for (const part of list)
      totals.set(part.spec.id, (totals.get(part.spec.id) ?? 0) + part.km2);
  const rank = DOMINANT_SEGMENTS.map(spec => spec.id).sort(
    (a, b) =>
      Number(b === INTACT) - Number(a === INTACT) ||
      (totals.get(b) ?? 0) - (totals.get(a) ?? 0)
  );
  const order = (id: string) => rank.indexOf(id);
  const years: DominantYear[] = perYear.map(({ year, parts: list }) => {
    const totalKm2 = list.reduce((sum, part) => sum + part.km2, 0);
    const share = (km2: number) => (totalKm2 > 0 ? (100 * km2) / totalKm2 : 0);
    const segments = list
      .filter(part => part.km2 >= NOTHING_KM2)
      .sort((a, b) => order(a.spec.id) - order(b.spec.id))
      .map(part => ({
        id: part.spec.id,
        label: part.spec.label,
        colour: part.spec.colour,
        pressure: part.spec.id !== INTACT,
        km2: part.km2,
        share: share(part.km2),
        classes: part.classes,
        carriedFrom: part.carriedFrom,
      }));
    return {
      year,
      totalKm2,
      segments,
      pressureShare: segments
        .filter(segment => segment.pressure)
        .reduce((sum, segment) => sum + segment.share, 0),
    };
  });
  return {
    years,
    intact: years.map(item => {
      const km2 =
        item.segments.find(segment => segment.id === INTACT)?.km2 ?? 0;
      return {
        year: item.year,
        km2,
        share: item.totalKm2 > 0 ? (100 * km2) / item.totalKm2 : null,
        carriedFrom: null,
      };
    }),
    legend: DOMINANT_SEGMENTS.filter(
      spec => (totals.get(spec.id) ?? 0) >= NOTHING_KM2
    )
      .sort((a, b) => order(a.id) - order(b.id))
      .map(spec => ({
        id: spec.id,
        label: spec.label,
        colour: spec.colour,
        pressure: spec.id !== INTACT,
        icon: spec.id === INTACT ? null : sectionIcon(spec.id),
      })),
    estimated,
  };
}

/**
 * The share of a place that is Intact in the latest year of the dominant
 * pressure, for the place's token: the list's figure, estimated from the area
 * where Hansen has no land data.
 * @param placeId - `places.id`.
 * @returns The year and percent, or null when it is not counted or not read.
 */
export async function loadIntactShare(
  placeId: string
): Promise<{ year: number; share: number } | null> {
  const supabase = placesClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('place_intact_percent')
    .select('year, percent')
    .eq('place_id', placeId)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as { year: number; percent: number };
  return { year: Number(row.year), share: Number(row.percent) };
}

/**
 * One class of the dominant pressure by year, for a row's sparkline.
 * @param dominant - The All chart.
 * @param classId - Such as `mines`.
 * @returns km² by year, 0 where the class has no area.
 */
function dominantSeries(dominant: DominantChart, classId: string): StatYear[] {
  return dominant.years.map(item => {
    const km2 =
      item.segments
        .flatMap(segment => segment.classes)
        .find(cls => cls.id === classId)?.km2 ?? 0;
    return {
      year: item.year,
      km2,
      share: item.totalKm2 > 0 ? (100 * km2) / item.totalKm2 : null,
      carriedFrom: null,
    };
  });
}

/**
 * The Landscape tab of one place.
 * @param rows - Its rows from `loadPlaceStats()`.
 * @param areaKm2 - The place's area, the share's whole where a sprout has no valid area.
 * @param lastYear - The timeline's last year. Cropland's chart runs to it.
 * @returns Nothing when the place has no stats.
 */
export function buildPlaceStats(
  rows: PlaceStatRow[],
  areaKm2: number | null,
  lastYear: number
): PlaceStats | null {
  if (!rows.length) return null;
  const single = (statId: string): number | null =>
    rows.find(row => row.statId === statId)?.value ?? null;
  const ofPlace = (km2: number): number | null =>
    areaKm2 ? (100 * km2) / areaKm2 : null;

  const crops = byYear(rows, 'crops_area');
  const cropsPercent = byYear(rows, 'crops_percent');
  const cropYears = [...crops.keys()].sort((a, b) => a - b);
  const cropSeries = cropYears.length
    ? fillYears(
        crops,
        cropYears[0],
        Math.max(lastYear, cropYears[cropYears.length - 1]),
        year => cropsPercent.get(year) ?? null
      )
    : [];
  const loss = byYear(rows, 'tree_loss_area');
  // Tree loss on the chart is cumulative, each year the loss since 2001, as
  // in the dominant pressure. A year with no row has no loss.
  const lossSeries: StatYear[] = [];
  if (loss.size) {
    let since = 0;
    for (
      let year = TREE_LOSS_YEARS.first;
      year <= TREE_LOSS_YEARS.last;
      year++
    ) {
      since += loss.get(year) ?? 0;
      lossSeries.push({
        year,
        km2: since,
        share: ofPlace(since),
        carriedFrom: null,
      });
    }
  }
  const dominant = buildDominant(rows, areaKm2);
  /** The dominant-pressure class of a snapshot theme, for its sparkline. */
  const DATED: Record<string, string> = { mines: 'mines', dams: 'dams' };

  const datedSeries = (
    themeId: string
  ): Pick<StatTheme, 'series' | 'seriesNote'> => {
    const classId = DATED[themeId];
    if (!classId || !dominant) return { series: null, seriesNote: null };
    return {
      series: dominantSeries(dominant, classId),
      seriesNote: 'As first pressure',
    };
  };

  const theme = (
    spec: ThemeSpec,
    colour: string
  ): Omit<StatTheme, 'colour'> | null => {
    if (spec.id === 'crops') {
      if (!cropSeries.length) return null;
      const series = cropSeries.filter(item => item.carriedFrom === null);
      const last = series[series.length - 1];
      return {
        id: spec.id,
        label: spec.label,
        km2: last.km2,
        share: last.share,
        kinds: [],
        series,
        seriesNote: null,
      };
    }
    if (spec.id === 'tree_loss') {
      if (!loss.size) return null;
      const km2 = [...loss.values()].reduce((sum, value) => sum + value, 0);
      return {
        id: spec.id,
        label: spec.label,
        km2,
        share: ofPlace(km2),
        kinds: [],
        series: lossSeries,
        seriesNote: null,
      };
    }
    if (spec.stat) {
      const km2 = single(spec.stat);
      if (km2 === null) return null;
      const valid = spec.id === 'built' ? single('built_valid_area') : null;
      return {
        id: spec.id,
        label: spec.label,
        km2,
        share:
          valid !== null ? (valid > 0 ? (100 * km2) / valid : 0) : ofPlace(km2),
        kinds: [],
        ...datedSeries(spec.id),
      };
    }
    const kinds = (spec.kinds ?? [])
      .map(([kind, label]) => ({
        id: kind,
        label,
        km2: single(`${spec.id}_${kind}_area`),
      }))
      .filter((kind): kind is StatKind => kind.km2 !== null);
    if (!kinds.length) return null;
    const km2 = kinds.reduce((sum, kind) => sum + kind.km2, 0);
    return {
      id: spec.id,
      label: spec.label,
      km2,
      share: ofPlace(km2),
      kinds: spec.hideKinds
        ? []
        : kinds.filter(kind => kind.km2 >= NOTHING_KM2),
      ...datedSeries(spec.id),
    };
  };

  // The rows follow the legend: its pressures by size, then any section the
  // dominant pressure does not show, by size. Within a section, by size.
  const legendOrder = (dominant?.legend ?? []).map(part => part.id);
  const placeOf = (id: string) => {
    const index = legendOrder.indexOf(id);
    return index < 0 ? legendOrder.length : index;
  };
  const total = (section: StatSection) =>
    section.themes.reduce((sum, item) => sum + item.km2, 0);
  const sections = SECTIONS.map(section => {
    const colour =
      DOMINANT_SEGMENTS.find(spec => spec.id === section.id)?.colour ??
      'var(--foreground)';
    return {
      id: section.id,
      label: section.label,
      icon: sectionIcon(section.id),
      title:
        catalog.layers.find(layer => layer.id === section.id)?.title ??
        section.label,
      themes: section.themes
        .map(spec => theme(spec, colour))
        .filter(
          (item): item is Omit<StatTheme, 'colour'> =>
            item !== null && item.km2 >= NOTHING_KM2
        )
        .map(item => ({ ...item, colour }))
        .sort((a, b) => b.km2 - a.km2),
    };
  })
    .filter(section => section.themes.length > 0)
    .sort((a, b) => placeOf(a.id) - placeOf(b.id) || total(b) - total(a));

  const charts: StatChart[] = [];
  const mapped = (years: StatYear[]) =>
    years.some(item => item.km2 >= NOTHING_KM2);
  if (mapped(cropSeries))
    charts.push({
      id: 'crops',
      label: 'Cropland',
      colour: CROPS_COLOUR,
      years: cropSeries,
    });
  if (mapped(lossSeries))
    charts.push({
      id: 'tree_loss',
      label: 'Tree loss',
      colour: TREE_LOSS_COLOUR,
      years: lossSeries,
    });
  return { sections, charts, dominant };
}

/**
 * Hectares for the Landscape tab.
 * @param km2 - A stored or summed area, in km².
 * @returns "0", "< 0.1", one decimal place below 10 ha, else whole hectares
 *   with thousands separators.
 */
export function formatStatHa(km2: number): string {
  if (km2 < NOTHING_KM2) return '0';
  const ha = km2 * 100;
  if (ha < 0.1) return '< 0.1';
  if (ha < 10) return ha.toFixed(1);
  return Math.round(ha).toLocaleString('en-GB');
}

/**
 * Hectares for a row's narrow columns: as `formatStatHa`, but from 100,000 ha
 * in three figures, such as "1.89m".
 * @param km2 - A stored or summed area, in km².
 */
export function formatStatHaShort(km2: number): string {
  const ha = km2 * 100;
  if (ha < 100_000) return formatStatHa(km2);
  return new Intl.NumberFormat('en-GB', {
    notation: 'compact',
    maximumSignificantDigits: 3,
  }).format(ha);
}

/**
 * A share of the place for the Landscape tab.
 * @param percent - 0 to 100.
 * @returns "0", "< 0.1", or one decimal place.
 */
export function formatShare(percent: number): string {
  if (percent <= 0) return '0';
  if (percent < 0.1) return '< 0.1';
  return percent.toFixed(1);
}

/** One source in the sources list, with the layers it feeds. */
export interface StatSource {
  title: string;
  url: string | null;
  /** The rows it feeds, such as Roads and Railways; "All" when it feeds only the dominant pressure. */
  layers: string[];
  /** The publisher's caveat, when it has one. */
  note: string | null;
}

/** The row a stat feeds, by the stat's id, or "All" for the dominant pressure. */
function statLayer(statId: string): string | null {
  if (statId.startsWith('dominant_')) return 'All';
  for (const section of SECTIONS)
    for (const spec of section.themes) {
      if (
        spec.stat &&
        (statId === spec.stat || statId.startsWith(`${spec.id}_`))
      )
        return spec.label;
      if (!spec.stat && statId.startsWith(`${spec.id}_`)) return spec.label;
    }
  return null;
}

/** Hansen et al.'s caveat goes with their source. */
const TREE_LOSS_NOTE = 'The loss Hansen et al. map, not an area estimate.';

/**
 * The sources list: each source once, with the rows it feeds. A source that
 * feeds a row is not also listed under All, which uses every source.
 * @param sprouts - From `loadPlaceStats()`.
 * @param rows - The place's rows, which name their sprouts.
 * @returns The sources that feed most rows first, then by title.
 */
export function statSources(
  sprouts: StatSprout[],
  rows: PlaceStatRow[]
): StatSource[] {
  const layersOf = new Map<string, Set<string>>();
  for (const row of rows) {
    const layer = statLayer(row.statId);
    if (!layer) continue;
    const set = layersOf.get(row.sproutId) ?? new Set<string>();
    set.add(layer);
    layersOf.set(row.sproutId, set);
  }
  const sources = new Map<string, StatSource>();
  for (const sprout of sprouts)
    for (const source of sprout.sources) {
      const entry = sources.get(source.title) ?? {
        title: source.title,
        url: source.url,
        layers: [],
        note: /global forest change/i.test(source.title)
          ? TREE_LOSS_NOTE
          : null,
      };
      for (const layer of layersOf.get(sprout.id) ?? [])
        if (!entry.layers.includes(layer)) entry.layers.push(layer);
      entry.url ??= source.url;
      sources.set(source.title, entry);
    }
  const order = SECTIONS.flatMap(section =>
    section.themes.map(spec => spec.label)
  );
  return [...sources.values()]
    .map(entry => {
      const own = entry.layers.filter(layer => layer !== 'All');
      return {
        ...entry,
        layers: (own.length ? own : entry.layers).sort(
          (a, b) => order.indexOf(a) - order.indexOf(b)
        ),
      };
    })
    .sort(
      (a, b) =>
        b.layers.length - a.layers.length || a.title.localeCompare(b.title)
    );
}

/**
 * A figure as copied: the bare number, without separators or unit.
 * @param km2 - An area in km².
 * @returns Hectares: whole from 10, one decimal from 0.1, else two significant figures.
 */
export function copyHa(km2: number): string {
  const ha = km2 * 100;
  if (ha >= 10) return String(Math.round(ha));
  if (ha >= 0.1) return ha.toFixed(1);
  return ha > 0 ? String(Number(ha.toPrecision(2))) : '0';
}

/** The methods in plain words, by `stat_methods.id`. */
const METHODS: Record<string, string> = {
  'area-weighted-ledger-v1':
    'Each figure adds up the area of the layer’s pixels inside the place, on the Earth’s true shape, counting a pixel on the edge by the part inside. Ground the place shares with another place counts in both.',
  'area-weighted-spheroid-v1':
    'Each figure adds up the area of the layer’s pixels inside the place, on the Earth’s true shape, counting a pixel on the edge by the part inside.',
};

/**
 * The methods the rows name, in plain words.
 * @param rows - The place's rows.
 * @returns One line a method, with its id.
 */
export function statMethods(
  rows: PlaceStatRow[]
): { id: string; text: string }[] {
  return [...new Set(rows.map(row => row.methodId))]
    .sort()
    .map(id => ({ id, text: METHODS[id] ?? '' }));
}

/**
 * A place's cropland for one year, for the place page.
 * @param rows - The place's rows.
 * @param year - The year.
 * @returns Area and percent, or null when either is not stored.
 */
export function croplandIn(
  rows: PlaceStatRow[],
  year: number
): { km2: number; percent: number } | null {
  const find = (statId: string) =>
    rows.find(row => row.statId === statId && row.year === year)?.value;
  const km2 = find('crops_area');
  const percent = find('crops_percent');
  return km2 === undefined || percent === undefined ? null : { km2, percent };
}
