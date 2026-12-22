import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildPlaceStats,
  croplandIn,
  formatShare,
  formatStatKm2,
  isNothing,
  loadPlaceStats,
  statCredits,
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
    expect(buildPlaceStats([], 100, 2024, 2025)).toBeNull();
  });

  it('orders the sections as the map’s Pressures buttons', () => {
    const stats = buildPlaceStats(
      rows([
        ['water_works_canal_area', 2026, 1],
        ['roads_track_area', 2026, 1],
        ['crops_area', 2024, 1],
        ['crops_percent', 2024, 1],
        ['built_area', 2023, 1],
        ['built_valid_area', 2023, 10],
        ['tree_loss_area', 2001, 1],
        ['mines_area', 2026, 1],
        ['power_lines_transmission_area', 2026, 1],
        ['pipelines_area', 2026, 1],
      ]),
      100,
      2024,
      2025
    );
    expect(stats?.sections.map(section => section.label)).toEqual([
      'Built',
      'Treeloss',
      'Mines',
      'Crops',
      'Transport',
      'Energy',
      'Oil and gas',
      'Dams',
    ]);
  });

  it('sums a theme from its kinds and leaves out kinds at 0', () => {
    const stats = buildPlaceStats(
      rows([
        ['roads_track_area', 2026, 20],
        ['roads_main_area', 2026, 5],
        ['roads_minor_area', 2026, 0],
        ['roads_major_area', 2026, 0],
      ]),
      1000,
      2024,
      2025
    );
    const roads = stats?.sections[0].themes[0];
    expect(roads).toMatchObject({ label: 'Roads', km2: 25, share: 2.5 });
    expect(roads?.kinds.map(kind => kind.label)).toEqual([
      'Main roads',
      'Tracks',
    ]);
  });

  it('marks a theme with nothing as none mapped', () => {
    const stats = buildPlaceStats(
      rows([
        ['oil_gas_sites_well_area', 2026, 0],
        ['oil_gas_sites_flare_area', 2026, 0],
      ]),
      100,
      2024,
      2025
    );
    const sites = stats?.sections[0].themes[0];
    expect(sites?.kinds).toEqual([]);
    expect(sites && isNothing(sites)).toBe(true);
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
      2024,
      2025
    );
    const [built, crops] = stats!.sections.map(section => section.themes[0]);
    expect(built.share).toBe(4);
    expect(crops.share).toBe(7.5);
  });

  it('shows cropland for the timeline’s year, or its last year past it', () => {
    const cropRows = rows([
      ['crops_area', 2015, 1],
      ['crops_percent', 2015, 0.1],
      ['crops_area', 2024, 4],
      ['crops_percent', 2024, 0.4],
    ]);
    const in2015 = buildPlaceStats(cropRows, 1000, 2015, 2025);
    expect(in2015?.sections[0].themes[0]).toMatchObject({
      label: 'Cropland, 2015',
      km2: 1,
      year: 2015,
    });
    const in2025 = buildPlaceStats(cropRows, 1000, 2025, 2025);
    expect(in2025?.sections[0].themes[0]).toMatchObject({
      label: 'Cropland, 2024',
      km2: 4,
      year: 2024,
    });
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
      2024,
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

  it('totals tree loss for 2001–2025 and charts each year', () => {
    const stats = buildPlaceStats(
      rows([
        ['tree_loss_area', 2001, 1],
        ['tree_loss_area', 2002, 2],
        ['tree_loss_area', 2025, 3],
      ]),
      100,
      2024,
      2025
    );
    expect(stats?.sections[0].themes[0]).toMatchObject({
      label: 'Tree loss, 2001–2025',
      km2: 6,
      share: 6,
    });
    const loss = stats?.charts.find(chart => chart.id === 'tree_loss');
    expect(loss?.years).toHaveLength(25);
    expect(loss?.years[2]).toEqual({
      year: 2003,
      km2: 2,
      share: 2,
      carriedFrom: 2002,
    });
  });

  it('has no chart for a type with nothing in any year', () => {
    const stats = buildPlaceStats(
      rows([
        ['tree_loss_area', 2001, 0],
        ['crops_area', 2024, 1],
        ['crops_percent', 2024, 1],
      ]),
      100,
      2024,
      2025
    );
    expect(stats?.charts.map(chart => chart.id)).toEqual(['crops']);
  });

  it('has no share where the place has no area', () => {
    const stats = buildPlaceStats(
      rows([['mines_area', 2026, 1]]),
      null,
      2024,
      2025
    );
    expect(stats?.sections[0].themes[0].share).toBeNull();
  });
});

describe('formats', () => {
  it('writes small areas and shares without a row of zeros', () => {
    expect(formatStatKm2(0)).toBe('0');
    expect(formatStatKm2(0.0008)).toBe('< 0.01');
    expect(formatStatKm2(1538.284)).toBe('1,538.28');
    expect(formatShare(0)).toBe('0');
    expect(formatShare(0.04)).toBe('< 0.1');
    expect(formatShare(12.34)).toBe('12.3');
  });
});

describe('statCredits', () => {
  it('joins sprouts that differ only by the year', () => {
    const glad = [{ title: 'GLAD', publisher: null, url: null }];
    expect(
      statCredits([
        { id: 'a', title: 'GLAD annual cropland 2016', sources: glad },
        { id: 'b', title: 'GLAD annual cropland 2015', sources: glad },
        { id: 'c', title: 'GLAD annual cropland 2024', sources: glad },
        { id: 'd', title: 'Buildings 2023', sources: [] },
        { id: 'e', title: 'Tree loss 2001-2025', sources: [] },
      ]).map(credit => credit.title)
    ).toEqual([
      'Buildings 2023',
      'GLAD annual cropland 2015–2024',
      'Tree loss 2001-2025',
    ]);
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
