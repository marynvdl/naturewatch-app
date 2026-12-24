import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildDominant,
  buildPlaceStats,
  classDataYear,
  croplandIn,
  formatShare,
  formatStatHa,
  formatStatHaShort,
  loadPlaceStats,
  copyHa,
  statSources,
  statMethods,
  type PlaceStatRow,
} from '@/places/stats';

const calls: [string, string, unknown][] = [];
let statRows: unknown[] = [];

vi.mock('@/places/api', () => ({
  placesClient: () => ({
    from: (table: string) => {
      const builder = {
        select: (columns: string) => {
          calls.push([table, 'select', columns]);
          return builder;
        },
        eq: (column: string, value: string) => {
          calls.push([table, column, value]);
          return Promise.resolve({ data: statRows, error: null });
        },
        in: (column: string, values: string[]) => {
          calls.push([table, column, values]);
          return Promise.resolve({
            data: values.map(id => ({
              id,
              title: `Title of ${id}`,
              sprout_sources: [
                { sources: { title: 'Source', publisher: null, url: null } },
              ],
            })),
            error: null,
          });
        },
      };
      return builder;
    },
  }),
}));

/** Rows on one sprout and the ledger method. */
function rows(values: [string, number, number][]): PlaceStatRow[] {
  return values.map(([statId, year, value]) => ({
    statId,
    year,
    value,
    sproutId: 's',
    methodId: 'area-weighted-ledger-v1',
  }));
}

describe('loadPlaceStats', () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it('reads every row of the place, then the sprouts they name', async () => {
    statRows = [
      {
        stat_id: 'crops_area',
        period_start: '2024-01-01',
        value: 2,
        sprout_id: 'cropland-2024-v2',
        stat_method_id: 'area-weighted-ledger-v1',
      },
      {
        stat_id: 'crops_percent',
        period_start: '2024-01-01',
        value: 1,
        sprout_id: 'cropland-2024-v2',
        stat_method_id: 'area-weighted-ledger-v1',
      },
    ];
    const result = await loadPlaceStats('p');
    expect(calls).toEqual([
      [
        'place_stats_preferred',
        'select',
        'stat_id, period_start, value, sprout_id, stat_method_id',
      ],
      ['place_stats_preferred', 'place_id', 'p'],
      [
        'sprouts',
        'select',
        'id, title, sprout_sources(sources(title, publisher, url))',
      ],
      ['sprouts', 'id', ['cropland-2024-v2']],
    ]);
    expect(result).toMatchObject({
      status: 'ok',
      rows: [{ statId: 'crops_area', year: 2024, value: 2 }, {}],
      sprouts: [{ id: 'cropland-2024-v2', sources: [{ title: 'Source' }] }],
    });
  });

  it('reads no sprouts for a place with no stats', async () => {
    statRows = [];
    expect(await loadPlaceStats('p')).toEqual({
      status: 'ok',
      rows: [],
      sprouts: [],
    });
    expect(calls.filter(call => call[0] === 'sprouts')).toEqual([]);
  });
});

describe('buildPlaceStats', () => {
  it('has nothing for a place with no rows', () => {
    expect(buildPlaceStats([], 100, 2025)).toBeNull();
  });

  it('orders the sections by size, ties in the map’s order', () => {
    const stats = buildPlaceStats(
      rows([
        ['water_works_canal_area', 2026, 1],
        ['roads_track_area', 2026, 2],
        ['crops_area', 2024, 3],
        ['crops_percent', 2024, 1],
        ['built_area', 2023, 1],
        ['built_valid_area', 2023, 10],
        ['tree_loss_area', 2001, 1],
        ['mines_area', 2026, 1],
        ['power_lines_transmission_area', 2026, 1],
        ['pipelines_area', 2026, 1],
      ]),
      100,
      2025
    );
    expect(stats?.sections.map(section => section.label)).toEqual([
      'Crops',
      'Transport',
      'Built',
      'Treeloss',
      'Mines',
      'Energy',
      'Oil and gas',
      'Dams',
    ]);
  });

  it('sums a theme from its kinds and leaves out kinds at 0', () => {
    const stats = buildPlaceStats(
      rows([
        ['railways_working_area', 2026, 20],
        ['railways_abandoned_area', 2026, 5],
        ['railways_disused_area', 2026, 0],
      ]),
      1000,
      2025
    );
    const railways = stats?.sections[0].themes[0];
    expect(railways).toMatchObject({ label: 'Railways', km2: 25, share: 2.5 });
    expect(railways?.kinds.map(kind => kind.label)).toEqual([
      'Working',
      'Abandoned',
    ]);
  });

  it('sums roads without listing their kinds', () => {
    const stats = buildPlaceStats(
      rows([
        ['roads_track_area', 2026, 20],
        ['roads_main_area', 2026, 5],
      ]),
      1000,
      2025
    );
    expect(stats?.sections[0].themes[0]).toMatchObject({
      label: 'Roads',
      km2: 25,
      kinds: [],
    });
  });

  it('leaves out a theme, and a section, with nothing', () => {
    const stats = buildPlaceStats(
      rows([
        ['oil_gas_sites_well_area', 2026, 0],
        ['oil_gas_sites_flare_area', 2026, 0],
        ['pipelines_area', 2026, 1],
        ['mines_area', 2026, 0],
      ]),
      100,
      2025
    );
    expect(stats?.sections.map(section => section.label)).toEqual([
      'Oil and gas',
    ]);
    expect(stats?.sections[0].themes.map(theme => theme.label)).toEqual([
      'Pipelines',
    ]);
  });

  it('shares built of its valid area and cropland by its stored percent', () => {
    const stats = buildPlaceStats(
      rows([
        ['built_area', 2023, 2],
        ['built_valid_area', 2023, 50],
        ['crops_area', 2024, 3],
        ['crops_percent', 2024, 7.5],
      ]),
      1000,
      2025
    );
    const of = (id: string) =>
      stats!.sections.find(section => section.id === id)!.themes[0];
    const [built, crops] = [of('built'), of('cropland')];
    expect(built.share).toBe(4);
    expect(crops.share).toBe(7.5);
  });

  it('shows cropland’s last year', () => {
    const cropRows = rows([
      ['crops_area', 2015, 1],
      ['crops_percent', 2015, 0.1],
      ['crops_area', 2024, 4],
      ['crops_percent', 2024, 0.4],
    ]);
    const in2015 = buildPlaceStats(cropRows, 1000, 2025);
    expect(in2015?.sections[0].themes[0]).toMatchObject({
      label: 'Crops',
      km2: 4,
      share: 0.4,
    });
    expect(
      in2015?.sections[0].themes[0].series?.map(item => item.year)
    ).toEqual([2015, 2024]);
  });

  it('carries a year with no value from the year before it', () => {
    const stats = buildPlaceStats(
      rows([
        ['crops_area', 2023, 3],
        ['crops_percent', 2023, 0.3],
        ['crops_area', 2024, 4],
        ['crops_percent', 2024, 0.4],
      ]),
      1000,
      2025
    );
    const crops = stats?.charts.find(chart => chart.id === 'crops');
    expect(crops?.years).toEqual([
      { year: 2023, km2: 3, share: 0.3, carriedFrom: null },
      { year: 2024, km2: 4, share: 0.4, carriedFrom: null },
      { year: 2025, km2: 4, share: 0.4, carriedFrom: 2024 },
    ]);
    // The sparkline draws stored years only.
    expect(stats?.sections[0].themes[0].series?.map(item => item.year)).toEqual(
      [2023, 2024]
    );
  });

  it('totals tree loss for 2001–2025 and charts the loss since 2001', () => {
    const stats = buildPlaceStats(
      rows([
        ['tree_loss_area', 2001, 1],
        ['tree_loss_area', 2002, 2],
        ['tree_loss_area', 2025, 3],
      ]),
      100,
      2025
    );
    expect(stats?.sections[0].themes[0]).toMatchObject({
      label: 'Treeloss',
      km2: 6,
      share: 6,
    });
    const loss = stats?.charts.find(chart => chart.id === 'tree_loss');
    expect(loss?.years).toHaveLength(25);
    expect(loss?.years.slice(0, 3)).toEqual([
      { year: 2001, km2: 1, share: 1, carriedFrom: null },
      { year: 2002, km2: 3, share: 3, carriedFrom: null },
      { year: 2003, km2: 3, share: 3, carriedFrom: null },
    ]);
    expect(loss?.years[24].km2).toBe(6);
  });

  it('has no chart for a type with nothing in any year', () => {
    const stats = buildPlaceStats(
      rows([
        ['tree_loss_area', 2001, 0],
        ['crops_area', 2024, 1],
        ['crops_percent', 2024, 1],
      ]),
      100,
      2025
    );
    expect(stats?.charts.map(chart => chart.id)).toEqual(['crops']);
  });

  it('has no share where the place has no area', () => {
    const stats = buildPlaceStats(rows([['mines_area', 2026, 1]]), null, 2025);
    expect(stats?.sections[0].themes[0].share).toBeNull();
  });
});

describe('buildDominant', () => {
  const dominantRows = rows([
    ['dominant_none_area', 2015, 80],
    ['dominant_water_area', 2015, 5],
    ['dominant_roads_area', 2015, 3],
    ['dominant_railways_area', 2015, 1],
    ['dominant_dams_area', 2015, 2],
    ['dominant_water_works_area', 2015, 1],
    ['dominant_built_area', 2015, 4],
    ['dominant_cropland_area', 2025, 4],
    ['dominant_none_area', 2025, 96],
  ]);

  it('has nothing for a place with no dominant rows', () => {
    expect(buildDominant(rows([['crops_area', 2024, 1]]))).toBeNull();
  });

  it('sums classes into sections, biggest first, each a share of the ground', () => {
    const chart = buildDominant(dominantRows)!;
    expect(chart.years.map(item => item.year)).toEqual([
      2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025,
    ]);
    const first = chart.years[0];
    expect(first.totalKm2).toBe(96);
    expect(first.segments.map(segment => [segment.label, segment.km2])).toEqual(
      [
        // Intact holds open water; ties keep the map's order.
        ['Intact', 85],
        ['Built', 4],
        ['Transport', 4],
        ['Dams', 3],
      ]
    );
    expect(first.segments[0].classes).toEqual([
      { id: 'intact', label: 'Intact', km2: 85, carriedFrom: null },
    ]);
    expect(first.pressureShare).toBeCloseTo((100 * 11) / 96);
    expect(chart.intact[0].share).toBeCloseTo((100 * 85) / 96);
  });

  it('fills a year with no rows as 0', () => {
    const chart = buildDominant(dominantRows)!;
    expect(chart.years[1]).toMatchObject({
      year: 2016,
      totalKm2: 0,
      segments: [],
      pressureShare: 0,
    });
  });

  it('marks a segment carried only when all its classes are', () => {
    const [first] = buildDominant(dominantRows)!.years;
    const of = (label: string) =>
      first.segments.find(segment => segment.label === label)!;
    expect(of('Built').carriedFrom).toBe(2023);
    expect(of('Transport').carriedFrom).toBe(2026);
    // Dams count from their own year; water works are carried.
    expect(of('Dams').carriedFrom).toBeNull();
    expect(of('Dams').classes.map(cls => cls.carriedFrom)).toEqual([
      null,
      2026,
    ]);
    const last = buildDominant(dominantRows)!.years[10];
    expect(last.segments[1]).toMatchObject({
      label: 'Crops',
      carriedFrom: 2024,
    });
  });

  it('names the data year of each class', () => {
    expect(classDataYear('cropland', 2020)).toBe(2020);
    expect(classDataYear('cropland', 2025)).toBe(2024);
    expect(classDataYear('built', 2015)).toBe(2023);
    expect(classDataYear('power_lines', 2015)).toBe(2026);
    expect(classDataYear('mines', 2015)).toBe(2015);
  });

  it('lists in the legend only the segments with area', () => {
    expect(buildDominant(dominantRows)!.legend.map(item => item.label)).toEqual(
      ['Intact', 'Built', 'Crops', 'Transport', 'Dams']
    );
    const [intact, built] = buildDominant(dominantRows)!.legend;
    expect(intact.icon).toBeNull();
    expect(built.icon).toBe('mdi-office-building');
  });

  it('keeps Intact as counted where the classes cover the place', () => {
    const chart = buildDominant(dominantRows, 105)!;
    expect(chart.estimated).toBe(false);
    expect(chart.intact[chart.intact.length - 1]).toMatchObject({
      km2: 96,
      share: 96,
    });
  });

  it('estimates Intact from the area where Hansen has no land data', () => {
    const chart = buildDominant(
      rows([
        ['dominant_roads_area', 2015, 10],
        ['dominant_roads_area', 2025, 20],
        ['dominant_built_area', 2025, 5],
      ]),
      100
    )!;
    expect(chart.estimated).toBe(true);
    expect(chart.intact[0]).toMatchObject({ km2: 90, share: 90 });
    expect(chart.intact[chart.intact.length - 1]).toMatchObject({
      km2: 75,
      share: 75,
    });
    expect(chart.years[chart.years.length - 1].totalKm2).toBe(100);
    expect(
      buildDominant(rows([['dominant_roads_area', 2025, 20]]))!.estimated
    ).toBe(false);
  });

  it('gives mines and dams a sparkline of their dominant ground', () => {
    const stats = buildPlaceStats(
      [
        ...dominantRows,
        ...rows([
          ['dams_dam_area', 2026, 2.5],
          ['dams_reservoir_area', 2026, 1],
          ['mines_area', 2026, 1],
        ]),
      ],
      100,
      2025
    )!;
    const dams = stats.sections.find(section => section.label === 'Dams')!
      .themes[0];
    expect(dams.km2).toBe(3.5);
    expect(dams.series?.map(item => item.km2).slice(0, 2)).toEqual([2, 0]);
    expect(dams.colour).toBe('#3182bd');
    expect(dams.seriesNote).toContain('first pressure');
    const mines = stats.sections.find(section => section.label === 'Mines')!
      .themes[0];
    expect(mines.series?.every(item => item.km2 === 0)).toBe(true);
  });
});

describe('formats', () => {
  it('writes small areas and shares without a row of zeros', () => {
    expect(formatStatHa(0)).toBe('0');
    expect(formatStatHa(0.0008)).toBe('< 0.1');
    expect(formatStatHa(0.05)).toBe('5.0');
    expect(formatStatHa(1538.284)).toBe('153,828');
    expect(formatStatHaShort(1538.284)).toBe('154k');
    expect(formatStatHaShort(18871.14)).toBe('1.89m');
    expect(formatStatHaShort(257.1)).toBe('25,710');
    expect(formatShare(0)).toBe('0');
    expect(formatShare(0.04)).toBe('< 0.1');
    expect(formatShare(12.34)).toBe('12.3');
  });
});

describe('statSources', () => {
  const osm = {
    title: 'OpenStreetMap',
    publisher: null,
    url: 'https://osm.org',
  };
  const gfc = {
    title: 'Global Forest Change GFC-2025-v1.13',
    publisher: null,
    url: null,
  };
  const nid = {
    title: 'National Inventory of Dams',
    publisher: null,
    url: null,
  };
  const sproutRows = (list: [string, string][]) =>
    list.map(([statId, sproutId]) => ({
      statId,
      year: 2025,
      value: 1,
      sproutId,
      methodId: 'area-weighted-ledger-v1',
    }));

  it('lists each source once, with the rows it feeds', () => {
    const sources = statSources(
      [
        { id: 'roads', title: 'Overture roads', sources: [osm] },
        { id: 'rail', title: 'Overture railways', sources: [osm] },
        { id: 'loss', title: 'Tree loss 2001-2025', sources: [gfc] },
        {
          id: 'all',
          title: 'Dominant pressure 2025',
          sources: [osm, gfc, nid],
        },
      ],
      sproutRows([
        ['roads_track_area', 'roads'],
        ['railways_working_area', 'rail'],
        ['tree_loss_area', 'loss'],
        ['dominant_none_area', 'all'],
      ])
    );
    expect(sources.map(source => source.title)).toEqual([
      'OpenStreetMap',
      'Global Forest Change GFC-2025-v1.13',
      'National Inventory of Dams',
    ]);
    expect(sources[0].layers).toEqual(['Roads', 'Railways']);
    expect(sources[0].url).toBe('https://osm.org');
    // A source of All alone says so; Hansen's caveat goes with Hansen.
    expect(sources[1].layers).toEqual(['Treeloss']);
    expect(sources[1].note).toContain('not an area estimate');
    expect(sources[2].layers).toEqual(['All']);
  });
});

describe('copyHa', () => {
  it('copies the bare hectares', () => {
    expect(copyHa(13.353)).toBe('1335');
    expect(copyHa(18871.14)).toBe('1887114');
    expect(copyHa(0.053)).toBe('5.3');
    expect(copyHa(0.00034)).toBe('0.034');
    expect(copyHa(0)).toBe('0');
  });
});

describe('statMethods and croplandIn', () => {
  it('names each method once, in plain words', () => {
    const methods = statMethods(
      rows([
        ['a', 2024, 1],
        ['b', 2024, 1],
      ])
    );
    expect(methods).toHaveLength(1);
    expect(methods[0].id).toBe('area-weighted-ledger-v1');
    expect(methods[0].text).toContain('part inside');
  });

  it('reads one year of cropland', () => {
    const cropRows = rows([
      ['crops_area', 2024, 2],
      ['crops_percent', 2024, 0.5],
    ]);
    expect(croplandIn(cropRows, 2024)).toEqual({ km2: 2, percent: 0.5 });
    expect(croplandIn(cropRows, 2023)).toBeNull();
  });
});
