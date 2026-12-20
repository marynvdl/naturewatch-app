import { describe, expect, it } from 'vitest';
import { catalog } from '..';
import {
  dotColorExpression,
  featureAt,
  featuresAt,
  markFeature,
  markLayerId,
  sameFeature,
  layerBase,
  featureCard,
  featureFilterOptions,
  featureFilters,
  featureLayerSpecs,
  featureMapIds,
  featureOpacityPaint,
  featureSources,
  formatArea,
  formatNumber,
  groupColorExpression,
  osmUrl,
  yearFilter,
  bitLabels,
} from '../featureLayers';
import type { CatalogFeatures } from '../types';
import type * as mapboxgl from 'mapbox-gl';

/** The layers that draw the parts, without the outlines of a hovered feature. */
function partsOnly(specs: mapboxgl.LayerSpecification[]) {
  return specs.filter(spec => !spec.id.endsWith('-mark'));
}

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
    const specs = partsOnly(
      featureLayerSpecs('Energy2025', [features], false, 0.5)
    );
    expect(specs.map(spec => spec.id)).toEqual([
      'Energy2025-features-dots',
      'Energy2025-features-fill',
      'Energy2025-features-points',
    ]);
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
    const inShown = [
      'in',
      ['get', 'group'],
      ['literal', ['coal', 'substation']],
    ];
    expect(featureFilters(features)).toEqual({
      dots: isPoint,
      fills: ['!', isPoint],
      lines: ['==', ['geometry-type'], 'LineString'],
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
          inShown,
        ],
      ],
      fills: ['all', ['!', isPoint], inShown],
      lines: ['all', ['==', ['geometry-type'], 'LineString'], inShown],
      points: ['all', isPoint, inShown],
    });
    const specs = partsOnly(
      featureLayerSpecs('E', [features], false, 1, ['wind'])
    );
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
    expect(featureFilterOptions([shared])).toEqual([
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

  it('finds the clicked feature only on fills, lines and points', () => {
    let asked: string[] = [];
    const map = {
      getStyle: () => ({
        layers: [
          'Energy2025',
          'Energy2025-features-dots',
          'Energy2025-features-fill',
          'Energy2025-features-points',
        ].map(id => ({ id })),
      }),
      queryRenderedFeatures: (
        _point: unknown,
        options: { layers: string[] }
      ) => {
        asked = options.layers;
        return [
          {
            layer: { id: 'Energy2025-features-points' },
            sourceLayer: 'sites',
            properties: { name: 'A' },
          },
        ];
      },
    } as unknown as mapboxgl.Map;
    expect(featureAt(map, [1, 2])).toEqual({
      base: 'Energy2025',
      sourceLayer: 'sites',
      properties: { name: 'A' },
      layerId: 'Energy2025-features-points',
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
        layers: ['E-features-dots', 'E-features-points'].map(id => ({ id })),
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

  describe('water parts', () => {
    const url = 'https://example.com/water.pmtiles';
    const card: CatalogFeatures['card'] = {
      title: 'name',
      rows: [
        { property: 'kind', label: 'Kind', format: 'group' },
        { property: 'height_m', label: 'Height', unit: 'm' },
        { property: 'capacity_mcm', label: 'Capacity', unit: 'million m³' },
        {
          property: 'source',
          label: 'Source',
          values: { gdw: 'Global Dam Watch', osm: 'OpenStreetMap' },
        },
      ],
      osmId: 'osm_id',
    };
    const dams: CatalogFeatures = {
      url,
      sourceLayer: 'dams',
      minzoom: 2,
      maxzoom: 13,
      pointMaxZoom: 9,
      groups: [{ id: 'dam', label: 'Dam', color: '#ffcc00' }],
      lineWidth: [
        [10, 2],
        [13, 4],
      ],
      card,
    };
    const reservoirs: CatalogFeatures = {
      url,
      sourceLayer: 'reservoirs',
      minzoom: 2,
      maxzoom: 13,
      cardMinZoom: 10,
      groups: [{ id: 'reservoir', label: 'Reservoir', color: '#2171b5' }],
      fillOpacity: 0.75,
      card,
    };
    const works: CatalogFeatures = {
      url,
      sourceLayer: 'works',
      minzoom: 6,
      maxzoom: 13,
      groupProperty: 'kind',
      groups: [
        { id: 'canal', label: 'Canal', color: '#00bcd4' },
        { id: 'weir', label: 'Weir', color: '#ffffff' },
      ],
      lineWidth: [
        [6, 0.6],
        [12, 2.5],
      ],
      card: { title: 'name', rows: [] },
    };
    const parts = [dams, reservoirs, works];
    type Spec = mapboxgl.LayerSpecification & {
      source: string;
      'source-layer': string;
      minzoom?: number;
      maxzoom?: number;
      filter?: unknown;
      paint: Record<string, unknown>;
    };

    it('reads one archive once, over the zooms of every part', () => {
      expect(featureSources('Water2025', parts)).toEqual([
        { id: 'Water2025-features', url, minzoom: 2, maxzoom: 13 },
      ]);
      expect(
        featureSources('E', [
          features,
          { ...works, url: 'https://example.com/other.pmtiles' },
        ]).map(source => source.id)
      ).toEqual(['E-features', 'E-features-works']);
    });

    it('draws the first part on top, with lines only where a part has a width', () => {
      const specs = partsOnly(
        featureLayerSpecs('W', parts, false, 1)
      ) as Spec[];
      expect(specs.map(spec => spec.id)).toEqual([
        'W-features-works-fill',
        'W-features-works-line',
        'W-features-works-points',
        'W-features-reservoirs-fill',
        'W-features-reservoirs-points',
        'W-features-dots',
        'W-features-fill',
        'W-features-line',
        'W-features-points',
      ]);
      specs.forEach(spec => expect(spec.source).toBe('W-features'));
      const byId = new Map(specs.map(spec => [spec.id, spec]));
      // Dams are dots to zoom 9, then shapes; the others are shapes at every zoom
      expect(byId.get('W-features-dots')?.maxzoom).toBe(10);
      expect(byId.get('W-features-fill')?.minzoom).toBe(10);
      expect(byId.get('W-features-reservoirs-fill')?.minzoom).toBeUndefined();
      expect(byId.get('W-features-works-line')?.minzoom).toBeUndefined();
      // A part with lines fills only polygons
      expect(byId.get('W-features-fill')?.filter).toEqual([
        '==',
        ['geometry-type'],
        'Polygon',
      ]);
      const line = byId.get('W-features-works-line')!;
      expect(line.paint['line-width']).toEqual([
        'interpolate',
        ['linear'],
        ['zoom'],
        6,
        0.6,
        12,
        2.5,
      ]);
      expect(line.paint['line-color']).toEqual([
        'match',
        ['get', 'kind'],
        'canal',
        '#00bcd4',
        'weir',
        '#ffffff',
        '#ffffff',
      ]);
      // A part with one group is one colour, and no outline anywhere
      expect(byId.get('W-features-dots')?.paint['circle-color']).toBe(
        '#ffcc00'
      );
      expect(byId.get('W-features-dots')?.paint['circle-radius']).toBe(2);
      const small = featureLayerSpecs(
        'W',
        [{ ...dams, dotRadius: 1.5 }],
        false,
        1
      ) as Spec[];
      expect(small[0].paint['circle-radius']).toBe(1.5);
      expect(byId.get('W-features-reservoirs-fill')?.paint).toEqual({
        'fill-color': '#2171b5',
        'fill-opacity': 0.75,
      });
      specs
        .filter(spec => spec.type === 'circle')
        .forEach(spec => expect(spec.paint['circle-stroke-width']).toBe(0));
    });

    it('hides a part whose only group is off, and keeps its dots by their own group', () => {
      const off = featureFilters(dams, ['dam']);
      const none = ['in', ['literal', 'dam'], ['literal', []]];
      expect(off.dots).toEqual([
        'all',
        ['==', ['geometry-type'], 'Point'],
        ['any', none],
      ]);
      expect(off.lines).toEqual([
        'all',
        ['==', ['geometry-type'], 'LineString'],
        none,
      ]);
      // Turning a kind of work off leaves the dams alone
      expect(featureFilters(dams, ['canal']).dots).toEqual([
        '==',
        ['geometry-type'],
        'Point',
      ]);
    });

    it('lists one toggle per kind across the parts', () => {
      expect(featureFilterOptions(parts).map(option => option.ids)).toEqual([
        ['dam'],
        ['reservoir'],
        ['canal'],
        ['weir'],
      ]);
      // In one colour, kinds merge unless the part keeps a toggle each
      const blue = parts.map(part => ({
        ...part,
        groups: part.groups.map(group => ({ ...group, color: '#3182bd' })),
      }));
      expect(featureFilterOptions(blue)).toEqual([
        {
          label: 'Dam, reservoir, canal and weir',
          color: '#3182bd',
          ids: ['dam', 'reservoir', 'canal', 'weir'],
        },
      ]);
      expect(
        featureFilterOptions(
          blue.map(part => ({ ...part, toggleEach: true }))
        ).map(option => option.label)
      ).toEqual(['Dam', 'Reservoir', 'Canal', 'Weir']);
    });

    it('sets the fill opacity a part asks for', () => {
      expect(
        featureOpacityPaint('W2025-features-reservoirs-fill', 0.5, parts)
      ).toEqual({ 'fill-opacity': 0.375 });
      expect(featureOpacityPaint('W2025-features-fill', 1, parts)).toEqual({
        'fill-opacity': 0.45,
      });
      expect(featureOpacityPaint('W2025-features-works-line', 0.4)).toEqual({
        'line-opacity': 0.4,
      });
    });

    it('lists the feature layers the map holds for a layer and year', () => {
      const map = {
        getStyle: () => ({
          layers: [
            'W2025',
            'W2025-features-dots',
            'W2025-features-works-line',
            'W2024-features-fill',
            'Places-fill',
          ].map(id => ({ id })),
        }),
      } as unknown as mapboxgl.Map;
      expect(featureMapIds(map, 'W2025')).toEqual([
        'W2025-features-dots',
        'W2025-features-works-line',
      ]);
    });

    it('formats numbers with units and stored values with words', () => {
      expect(
        featureCard(reservoirs, {
          name: 'Gariep Dam',
          height_m: 88,
          capacity_mcm: 5340.5,
          source: 'gdw',
        })
      ).toEqual({
        title: 'Gariep Dam',
        rows: [
          { label: 'Kind', value: 'Reservoir' },
          { label: 'Height', value: '88 m' },
          { label: 'Capacity', value: '5,341 million m³' },
          { label: 'Source', value: 'Global Dam Watch' },
        ],
        osmUrl: null,
      });
      // OpenStreetMap as the source only repeats the link under the rows
      expect(
        featureCard(reservoirs, {
          name: 'Makhohlola Dam',
          source: 'osm',
          osm_id: 'w5',
        }).rows
      ).toEqual([{ label: 'Kind', value: 'Reservoir' }]);
      expect(
        featureCard(reservoirs, { name: 'X', source: 'osm' }).rows
      ).toContainEqual({ label: 'Source', value: 'OpenStreetMap' });
      expect(formatNumber(0.004, 'km²')).toBe('0.004 km²');
      expect(formatNumber(2.345)).toBe('2.35');
      expect(formatNumber(12.34, 'm')).toBe('12.3 m');
    });

    it('links a row to a whole web address only', () => {
      const linked: CatalogFeatures = {
        ...reservoirs,
        card: {
          title: 'name',
          rows: [{ property: 'source', label: 'Source', link: 'page' }],
        },
      };
      const row = (page: unknown) =>
        featureCard(linked, { name: 'X', source: 'Register', page }).rows[0];
      expect(row('https://example.com/7')).toEqual({
        label: 'Source',
        value: 'Register',
        url: 'https://example.com/7',
      });
      ['see page 7', 'https://example.com/WY1 /x', 'javascript:alert(1)', null]
        .map(row)
        .forEach(shown =>
          expect(shown).toEqual({ label: 'Source', value: 'Register' })
        );
    });

    describe('a click on dots', () => {
      const near: CatalogFeatures = { ...dams, cardMinZoom: 2 };
      interface Drawn {
        layer: string;
        x: number;
        y: number;
        id: string;
      }
      /** A map holding the parts' layers, with 2 px dots drawn at pixel places. */
      const drawnMap = (
        zoom: number,
        spec: CatalogFeatures[],
        drawn: Drawn[]
      ) =>
        ({
          getStyle: () => ({ layers: featureLayerSpecs('W', spec, false, 1) }),
          getZoom: () => zoom,
          project: ([x, y]: [number, number]) => ({ x, y }),
          queryRenderedFeatures: (
            box: [number, number] | [[number, number], [number, number]],
            options: { layers: string[] }
          ) => {
            const [[x1, y1], [x2, y2]] = Array.isArray(box[0])
              ? (box as [[number, number], [number, number]])
              : [box as [number, number], box as [number, number]];
            return drawn
              .filter(
                dot =>
                  options.layers.includes(dot.layer) &&
                  dot.x >= x1 - 2 &&
                  dot.x <= x2 + 2 &&
                  dot.y >= y1 - 2 &&
                  dot.y <= y2 + 2
              )
              .map(dot => ({
                layer: { id: dot.layer },
                sourceLayer: 'dams',
                geometry: { type: 'Point', coordinates: [dot.x, dot.y] },
                properties: { dam_id: dot.id },
              }));
          },
        }) as unknown as mapboxgl.Map;
      const dot = (x: number, id: string, layer = 'W-features-dots') => ({
        layer,
        x,
        y: 50,
        id,
      });

      it('finds a dot only where the part opens cards zoomed out', () => {
        const drawn = [dot(50, 'a')];
        expect(
          featureAt(drawnMap(5, [near], drawn), [50, 50])?.properties
        ).toEqual({ dam_id: 'a' });
        // Energy's and Mines' dots open no card
        expect(featureAt(drawnMap(5, [dams], drawn), [50, 50])).toBeNull();
      });

      it('takes the nearest dot, within a short reach', () => {
        const map = drawnMap(5, [near], [dot(53, 'far'), dot(49, 'near')]);
        expect(featureAt(map, [50, 50])?.properties).toEqual({
          dam_id: 'near',
        });
        // 3 px past a 2 px dot is the last pixel that counts
        expect(featureAt(map, [58, 50])?.properties).toEqual({ dam_id: 'far' });
        expect(featureAt(map, [59, 50])).toBeNull();
      });

      it('keeps the longer reach from zoom 10', () => {
        const map = drawnMap(11, [near], [dot(50, 'a', 'W-features-points')]);
        expect(featureAt(map, [58, 50])?.properties).toEqual({ dam_id: 'a' });
        expect(featureAt(map, [59, 50])).toBeNull();
      });
    });
  });

  it('keeps the map id of a vector layer across years, so it is not drawn again', () => {
    const vector = { title: 'Dams', type: 'vector' };
    expect(layerBase(vector, 2019)).toBe(layerBase(vector, 2025));
    const raster = { title: 'Fire', type: 'raster' };
    expect(layerBase(raster, 2019)).toBe('Fire2019');
  });

  it('filters a dated part by the timeline year, keeping undated features', () => {
    const dated: CatalogFeatures = { ...features, yearProperty: 'since' };
    const byYear = [
      'any',
      ['!', ['has', 'since']],
      ['<=', ['to-number', ['get', 'since']], 2016],
    ];
    expect(yearFilter(dated, 2016)).toEqual(byYear);
    // No year property, or no year, leaves the filters as they were
    expect(yearFilter(features, 2016)).toBeNull();
    expect(yearFilter(dated)).toBeNull();
    expect(featureFilters(features, [], 2016)).toEqual(
      featureFilters(features)
    );
    const filters = featureFilters(dated, [], 2016);
    expect(filters.dots).toEqual([
      'all',
      ['==', ['geometry-type'], 'Point'],
      byYear,
    ]);
    expect(filters.fills).toEqual([
      'all',
      ['!', ['==', ['geometry-type'], 'Point']],
      byYear,
    ]);
    // With a kind turned off, both apply
    const off = featureFilters(dated, ['coal'], 2016);
    expect(off.fills).toEqual([
      'all',
      ['!', ['==', ['geometry-type'], 'Point']],
      ['in', ['get', 'group'], ['literal', ['wind', 'substation']]],
      byYear,
    ]);
    // The map layers carry the year filter too
    const specs = partsOnly(
      featureLayerSpecs('Mines2016', [dated], false, 1, [], 2016)
    );
    specs.forEach(spec =>
      expect(JSON.stringify((spec as { filter: unknown }).filter)).toContain(
        '"<="'
      )
    );
  });

  it('takes an edited dam year before the year in the tiles', () => {
    const water = catalog.layers.find(layer => layer.id === 'water')!.tiles
      .features!;
    const edited = { 'gdw:7': 2020, 'osm:w1': 1970 };
    expect(yearFilter(water[0], 2019, edited)).toEqual([
      '<=',
      [
        'match',
        ['get', 'dam_id'],
        'gdw:7',
        2020,
        'osm:w1',
        1970,
        ['to-number', ['coalesce', ['get', 'since'], 0]],
      ],
      2019,
    ]);
    // Only dams have edits, and without any the filter is as before
    const mines: CatalogFeatures = { ...features, yearProperty: 'since' };
    expect(yearFilter(mines, 2019, edited)).toEqual(yearFilter(mines, 2019));
    expect(yearFilter(water[0], 2019, {})).toEqual(yearFilter(water[0], 2019));
    // Canals and weirs have no year
    expect(yearFilter(water[2], 2019, edited)).toBeNull();
    const specs = featureLayerSpecs('Dams', water, false, 1, [], 2019, edited);
    expect(
      specs.filter(spec =>
        JSON.stringify(spec).includes('"match",["get","dam_id"]')
      )
    ).not.toHaveLength(0);
  });

  it('lists the sources a bit value holds, each once', () => {
    const values = {
      '1': 'Tang and Werner 2023',
      '2': 'Xu et al. 2026',
      '4': 'OpenStreetMap',
      '8': 'OpenStreetMap',
    };
    expect(bitLabels(3, values)).toBe('Tang and Werner 2023, Xu et al. 2026');
    expect(bitLabels(14, values)).toBe('Xu et al. 2026, OpenStreetMap');
    expect(bitLabels('12', values)).toBe('OpenStreetMap');
    expect(bitLabels(0, values)).toBeNull();
    expect(bitLabels(undefined, values)).toBeNull();
    expect(bitLabels(64, values)).toBeNull();
  });

  it('shows a missing text and bit labels on the card', () => {
    const part: CatalogFeatures = {
      ...features,
      groupProperty: 'kind',
      groups: [{ id: 'mine', label: 'Mine', color: '#111111' }],
      card: {
        title: 'names',
        rows: [
          { property: 'kind', label: 'Kind', format: 'group' },
          {
            property: 'since',
            label: 'First year',
            values: { '1990': '1985–1990' },
            missing: 'Not dated',
          },
          { property: 'operators', label: 'Operators' },
          {
            property: 'sources',
            label: 'Sources',
            format: 'bits',
            values: { '1': 'Tang and Werner 2023', '2': 'Xu et al. 2026' },
          },
        ],
      },
    };
    expect(featureCard(part, { kind: 'mine', sources: 3 })).toEqual({
      title: 'Mine',
      rows: [
        { label: 'First year', value: 'Not dated' },
        { label: 'Sources', value: 'Tang and Werner 2023, Xu et al. 2026' },
      ],
      osmUrl: null,
    });
    expect(
      featureCard(part, { kind: 'mine', since: 1990, names: 'Kamoto' }).rows
    ).toEqual([
      { label: 'Kind', value: 'Mine' },
      { label: 'First year', value: '1985–1990' },
    ]);
  });

  describe('proposed features and shared toggles', () => {
    const lines: CatalogFeatures = {
      url: 'https://example.com/oil-gas.pmtiles',
      sourceLayer: 'pipelines',
      minzoom: 2,
      maxzoom: 13,
      proposedProperty: 'proposed',
      groups: [{ id: 'pipeline', label: 'Pipeline', color: '#5b3a8c' }],
      lineWidth: [
        [2, 0.5],
        [13, 2.5],
      ],
      card: { title: 'name', rows: [] },
    };
    const sites: CatalogFeatures = {
      url: 'https://example.com/oil-gas.pmtiles',
      sourceLayer: 'sites',
      minzoom: 2,
      maxzoom: 13,
      groupProperty: 'kind',
      proposedProperty: 'proposed',
      groups: [
        { id: 'flare', label: 'Flare', color: '#8f6cc8' },
        {
          id: 'refinery',
          label: 'Refinery',
          color: '#2f1a52',
          toggleLabel: 'Facilities',
        },
        {
          id: 'lng',
          label: 'LNG terminal',
          color: '#2f1a52',
          toggleLabel: 'Facilities',
        },
      ],
      card: { title: 'name', rows: [] },
    };
    const proposed = ['to-boolean', ['coalesce', ['get', 'proposed'], false]];
    const paint = (id: string, parts: CatalogFeatures[]) =>
      featureLayerSpecs('Oil2025', parts, false, 0.8).find(
        spec => spec.id === id
      )?.paint as Record<string, unknown>;

    it('dashes a proposed line', () => {
      expect(paint('Oil2025-features-line', [lines])['line-dasharray']).toEqual(
        ['case', proposed, ['literal', [2, 2]], ['literal', [1, 0]]]
      );
    });

    it('draws a proposed point as a ring in its group colour', () => {
      const points = paint('Oil2025-features-sites-points', [lines, sites]);
      expect(points['circle-opacity']).toEqual(['case', proposed, 0, 0.8]);
      expect(points['circle-stroke-opacity']).toBe(0.8);
      expect(points['circle-stroke-width']).toEqual(['case', proposed, 1.5, 0]);
      expect(points['circle-stroke-color']).toEqual(
        groupColorExpression(sites, false)
      );
      expect(
        featureOpacityPaint('Oil2025-features-sites-points', 0.5, [
          lines,
          sites,
        ])
      ).toEqual({
        'circle-opacity': ['case', proposed, 0, 0.5],
        'circle-stroke-opacity': 0.5,
      });
    });

    it('draws a part without proposedProperty as before', () => {
      const plain = { ...sites, proposedProperty: undefined };
      const points = paint('Oil2025-features-points', [plain]);
      expect(points['circle-opacity']).toBe(0.8);
      expect(points['circle-stroke-width']).toBe(0);
      expect(points['circle-stroke-color']).toBeUndefined();
      const line = paint('Oil2025-features-line', [
        { ...lines, proposedProperty: undefined },
      ]);
      expect(line['line-dasharray']).toBeUndefined();
    });

    it('sizes points by the pointRadius stops of the part', () => {
      const sized = {
        ...sites,
        pointRadius: [
          [2, 1],
          [10, 3],
        ],
      } as CatalogFeatures;
      expect(
        paint('Oil2025-features-points', [sized])['circle-radius']
      ).toEqual(['interpolate', ['linear'], ['zoom'], 2, 1, 10, 3]);
    });

    it('gives groups that share a colour and a toggle label one toggle', () => {
      expect(featureFilterOptions([lines, sites])).toEqual([
        { label: 'Pipeline', color: '#5b3a8c', ids: ['pipeline'] },
        { label: 'Flare', color: '#8f6cc8', ids: ['flare'] },
        {
          label: 'Facilities',
          color: '#2f1a52',
          ids: ['refinery', 'lng'],
        },
      ]);
      // A group of the same colour without the label keeps its own toggle
      const apart = {
        ...sites,
        groups: [
          ...sites.groups,
          { id: 'station', label: 'Station', color: '#2f1a52' },
        ],
      };
      expect(featureFilterOptions([apart]).map(o => o.label)).toEqual([
        'Flare',
        'Facilities',
        'Station',
      ]);
    });
  });
});

describe('the outline of a hovered feature', () => {
  const mines = (
    catalog.layers.find(layer => layer.id === 'mines')!.tiles as {
      features: CatalogFeatures[];
    }
  ).features;

  it('adds one empty outline over each drawing, on top', () => {
    const specs = featureLayerSpecs('Mines', mines, false, 1);
    const marks = specs.filter(spec => spec.id.endsWith('-mark'));
    expect(marks.map(spec => [spec.id, spec.type])).toEqual([
      ['Mines-features-dots-mark', 'circle'],
      ['Mines-features-fill-mark', 'line'],
      ['Mines-features-points-mark', 'circle'],
    ]);
    expect(specs.slice(-marks.length)).toEqual(marks);
    marks.forEach(spec =>
      expect((spec as { filter: unknown }).filter).toEqual(['literal', false])
    );
    const satellite = featureLayerSpecs('Mines', mines, true, 1).find(
      spec => spec.id === markLayerId('Mines-features-fill')
    ) as { paint: Record<string, unknown> };
    expect(satellite.paint['line-color']).toBe('#ffffff');
  });

  it('counts mark layers as the layer’s own, but keeps their opacity', () => {
    const ids = featureLayerSpecs('Mines', mines, false, 1).map(
      spec => spec.id
    );
    const map = {
      getStyle: () => ({ layers: ids.map(id => ({ id })) }),
    } as unknown as mapboxgl.Map;
    expect(featureMapIds(map, 'Mines')).toEqual(ids);
    expect(featureOpacityPaint('Mines-features-fill-mark', 0.5, mines)).toBe(
      null
    );
  });

  it('keeps the features with all of the hovered one’s properties', () => {
    expect(sameFeature({ kind: 'mine', area: 12, nested: { a: 1 } })).toEqual([
      'all',
      ['==', ['get', 'kind'], 'mine'],
      ['==', ['get', 'area'], 12],
    ]);
    expect(sameFeature({})).toEqual(['literal', false]);
  });

  it('outlines the hovered feature and clears the other outlines', () => {
    const filters: Record<string, unknown> = {};
    const map = {
      getStyle: () => ({
        layers: [
          { id: 'Mines-features-fill' },
          { id: 'Mines-features-fill-mark' },
          { id: 'Dams-features-points-mark' },
        ],
      }),
      setFilter: (id: string, filter: unknown) => (filters[id] = filter),
    } as unknown as mapboxgl.Map;
    markFeature(map, {
      base: 'Mines',
      sourceLayer: 'mines',
      properties: { name: 'Konkola' },
      layerId: 'Mines-features-fill',
    });
    expect(filters).toEqual({
      'Mines-features-fill-mark': ['all', ['==', ['get', 'name'], 'Konkola']],
      'Dams-features-points-mark': ['literal', false],
    });
    markFeature(map, null);
    expect(filters['Mines-features-fill-mark']).toEqual(['literal', false]);
  });

  it('finds every clickable feature near a point once, top first', () => {
    let asked: string[] = [];
    const map = {
      getStyle: () => ({
        layers: [
          'Mines-features-fill',
          'Mines-features-fill-mark',
          'Dams-features-points',
          'Mines-features-dots',
        ].map(id => ({ id })),
      }),
      queryRenderedFeatures: (_box: unknown, options: { layers: string[] }) => {
        asked = options.layers;
        return [
          {
            layer: { id: 'Dams-features-points' },
            sourceLayer: 'dams',
            properties: { dam_id: '1' },
          },
          {
            layer: { id: 'Mines-features-fill' },
            sourceLayer: 'mines',
            properties: { name: 'A' },
          },
          {
            layer: { id: 'Mines-features-fill' },
            sourceLayer: 'mines',
            properties: { name: 'A' },
          },
        ];
      },
    } as unknown as mapboxgl.Map;
    expect(featuresAt(map, [10, 10]).map(hit => hit.layerId)).toEqual([
      'Dams-features-points',
      'Mines-features-fill',
    ]);
    expect(asked).toEqual(['Mines-features-fill', 'Dams-features-points']);
  });
});
