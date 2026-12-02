import { describe, expect, it } from 'vitest';
import {
  dotColorExpression,
  featureAt,
  featureCard,
  featureFilterOptions,
  featureFilters,
  featureLayerSpecs,
  featureMapIds,
  featureOpacityPaint,
  formatArea,
  groupColorExpression,
  osmUrl,
} from '../featureLayers';
import type { CatalogFeatures } from '../types';
import type * as mapboxgl from 'mapbox-gl';

const features: CatalogFeatures = {
  url: 'https://example.com/sites.pmtiles',
  sourceLayer: 'sites',
  minzoom: 2,
  maxzoom: 14,
  pointMaxZoom: 9,
  groupProperty: 'group',
  groups: [
    { id: 'coal', label: 'Coal', color: '#111111', colorSatellite: '#eeeeee' },
    { id: 'wind', label: 'Wind', color: '#5aa9e6' },
    { id: 'substation', label: 'Substation', color: '#c51b7d' },
  ],
  card: {
    title: 'name',
    rows: [
      { property: 'group', label: 'Kind', format: 'group' },
      { property: 'operator', label: 'Operator' },
      { property: 'area_m2', label: 'Area', format: 'area' },
    ],
    osmId: 'osm_id',
  },
};

describe('feature layers', () => {
  it('colours a merged dot by the first group it holds', () => {
    expect(dotColorExpression(features, false)).toEqual([
      'case',
      ['>', ['coalesce', ['get', 'w_coal'], 0], 0],
      '#111111',
      ['>', ['coalesce', ['get', 'w_wind'], 0], 0],
      '#5aa9e6',
      ['>', ['coalesce', ['get', 'w_substation'], 0], 0],
      '#c51b7d',
      groupColorExpression(features, false),
    ]);
  });

  it('uses the satellite colour where a group has one', () => {
    expect(groupColorExpression(features, true)).toEqual([
      'match',
      ['get', 'group'],
      'coal',
      '#eeeeee',
      'wind',
      '#5aa9e6',
      'substation',
      '#c51b7d',
      '#c51b7d',
    ]);
  });

  it('draws dots to pointMaxZoom and shapes from the next zoom', () => {
    const specs = featureLayerSpecs('Energy2025', features, false, 0.5);
    expect(specs.map(spec => spec.id)).toEqual(featureMapIds('Energy2025'));
    const [dots, fill, points] = specs as (mapboxgl.LayerSpecification & {
      minzoom?: number;
      maxzoom?: number;
      paint: Record<string, unknown>;
    })[];
    expect(dots).toMatchObject({
      type: 'circle',
      source: 'Energy2025-features',
      'source-layer': 'sites',
      maxzoom: 10,
    });
    expect(dots.paint['circle-radius']).toBe(2);
    expect(dots.paint['circle-stroke-width']).toBe(0);
    expect(dots.paint['circle-opacity']).toBe(0.5);
    [fill, points].forEach(spec => expect(spec.minzoom).toBe(10));
    expect(fill.paint['fill-opacity']).toBeCloseTo(0.225);
    expect(points.type).toBe('circle');
    // Points grow with zoom, so they are easy to click
    expect(points.paint['circle-radius']).toEqual([
      'interpolate',
      ['linear'],
      ['zoom'],
      10,
      4,
      14,
      7,
    ]);
    expect(points.paint['circle-stroke-width']).toBe(0);
    // With every group on, points and fills are split by geometry only
    expect((points as { filter?: unknown }).filter).toEqual([
      '==',
      ['geometry-type'],
      'Point',
    ]);
    expect((fill as { filter?: unknown }).filter).toEqual([
      '!',
      ['==', ['geometry-type'], 'Point'],
    ]);
  });

  it('colours a merged dot by the first group that is on', () => {
    expect(dotColorExpression(features, false, ['coal'])).toEqual([
      'case',
      ['>', ['coalesce', ['get', 'w_wind'], 0], 0],
      '#5aa9e6',
      ['>', ['coalesce', ['get', 'w_substation'], 0], 0],
      '#c51b7d',
      groupColorExpression(features, false),
    ]);
  });

  it('hides the groups that are off', () => {
    const isPoint = ['==', ['geometry-type'], 'Point'];
    expect(featureFilters(features)).toEqual({
      dots: isPoint,
      fills: ['!', isPoint],
      points: isPoint,
    });
    expect(featureFilters(features, ['wind'])).toEqual({
      dots: [
        'all',
        isPoint,
        [
          'any',
          ['>', ['coalesce', ['get', 'w_coal'], 0], 0],
          ['>', ['coalesce', ['get', 'w_substation'], 0], 0],
        ],
      ],
      fills: [
        'all',
        ['!', isPoint],
        ['in', ['get', 'group'], ['literal', ['coal', 'substation']]],
      ],
      points: [
        'all',
        isPoint,
        ['in', ['get', 'group'], ['literal', ['coal', 'substation']]],
      ],
    });
    const specs = featureLayerSpecs('E', features, false, 1, ['wind']);
    expect(specs.map(spec => (spec as { filter?: unknown }).filter)).toEqual([
      featureFilters(features, ['wind']).dots,
      featureFilters(features, ['wind']).fills,
      featureFilters(features, ['wind']).points,
    ]);
  });

  it('makes one filter toggle per colour', () => {
    const shared: CatalogFeatures = {
      ...features,
      groups: [
        ...features.groups.slice(0, 2),
        { id: 'other', label: 'Other', color: '#c4c4c4' },
        { id: 'storage', label: 'Storage', color: '#c4c4c4' },
        {
          id: 'substation',
          label: 'Substation',
          color: '#c4c4c4',
          pluralLabel: 'Substations',
        },
      ],
    };
    expect(featureFilterOptions(shared)).toEqual([
      { label: 'Coal', color: '#111111', ids: ['coal'] },
      { label: 'Wind', color: '#5aa9e6', ids: ['wind'] },
      {
        label: 'Other, storage and substations',
        color: '#c4c4c4',
        ids: ['other', 'storage', 'substation'],
      },
    ]);
  });

  it('sets the opacity of feature layers and nothing else', () => {
    expect(featureOpacityPaint('Energy2025-features-fill', 1)).toEqual({
      'fill-opacity': 0.45,
    });
    expect(featureOpacityPaint('Energy2025-features-dots', 0.3)).toEqual({
      'circle-opacity': 0.3,
    });
    expect(featureOpacityPaint('Energy2025', 1)).toBeNull();
    expect(featureOpacityPaint('Energy2025-solid', 1)).toBeNull();
  });

  it('finds the clicked feature only on fills and points', () => {
    let asked: string[] = [];
    const map = {
      getStyle: () => ({
        layers: featureMapIds('Energy2025').map(id => ({ id })),
      }),
      queryRenderedFeatures: (
        _point: unknown,
        options: { layers: string[] }
      ) => {
        asked = options.layers;
        return [
          {
            layer: { id: 'Energy2025-features-points' },
            properties: { name: 'A' },
          },
        ];
      },
    } as unknown as mapboxgl.Map;
    expect(featureAt(map, [1, 2])).toEqual({
      base: 'Energy2025',
      properties: { name: 'A' },
    });
    expect(asked).toEqual([
      'Energy2025-features-fill',
      'Energy2025-features-points',
    ]);
  });

  it('finds a point a few pixels off the click', () => {
    const asked: unknown[] = [];
    const map = {
      getStyle: () => ({
        layers: featureMapIds('E').map(id => ({ id })),
      }),
      queryRenderedFeatures: (geometry: unknown) => {
        asked.push(geometry);
        return asked.length === 1
          ? []
          : [{ layer: { id: 'E-features-points' }, properties: { name: 'T' } }];
      },
    } as unknown as mapboxgl.Map;
    expect(featureAt(map, [100, 50])?.properties).toEqual({ name: 'T' });
    expect(asked[1]).toEqual([
      [94, 44],
      [106, 56],
    ]);
  });

  it('builds the card rows, leaving out empty values', () => {
    expect(
      featureCard(features, {
        name: 'Noupoort Wind Farm',
        group: 'wind',
        operator: '',
        area_m2: 123456,
        osm_id: 'w42',
      })
    ).toEqual({
      title: 'Noupoort Wind Farm',
      rows: [
        { label: 'Kind', value: 'Wind' },
        { label: 'Area', value: '12 ha' },
      ],
      osmUrl: 'https://www.openstreetmap.org/way/42',
    });
  });

  it('leaves out a row that repeats the group', () => {
    const card = featureCard(
      {
        ...features,
        card: {
          ...features.card,
          rows: [
            { property: 'group', label: 'Kind', format: 'group' },
            { property: 'source', label: 'Energy source' },
          ],
        },
      },
      { name: 'Noupoort', group: 'wind', source: 'wind' }
    );
    expect(card.rows).toEqual([{ label: 'Kind', value: 'Wind' }]);
    const mixed = featureCard(
      {
        ...features,
        card: {
          ...features.card,
          rows: [
            { property: 'group', label: 'Kind', format: 'group' },
            { property: 'source', label: 'Energy source' },
          ],
        },
      },
      { name: 'Noupoort', group: 'wind', source: 'wind;solar' }
    );
    expect(mixed.rows).toHaveLength(2);
  });

  it('titles a site without a name by its group', () => {
    const card = featureCard(features, { group: 'substation', osm_id: 'x1' });
    expect(card.title).toBe('Substation');
    // The group row would only repeat the title
    expect(card.rows).toEqual([]);
    expect(card.osmUrl).toBeNull();
  });

  it('formats areas and OpenStreetMap ids', () => {
    expect(formatArea(10000)).toBe('1 ha');
    expect(formatArea(2500)).toBe('0.25 ha');
    expect(formatArea(56789)).toBe('5.7 ha');
    expect(formatArea(12_345_678)).toBe('1,235 ha');
    expect(osmUrl('n7')).toBe('https://www.openstreetmap.org/node/7');
    expect(osmUrl('r900')).toBe('https://www.openstreetmap.org/relation/900');
    expect(osmUrl(undefined)).toBeNull();
  });
});
