import { describe, expect, it } from 'vitest';
import { Ajv } from 'ajv';
import schema from '../layers.schema.json';
import rawCatalog from '../layers.json';
import { catalogImages } from '../assets';
import {
  buildSourceRows,
  buildMapLayers,
  catalog,
  getTimelineRange,
  layerUrl,
  yearSpan,
  resolveLayerYear,
} from '../index';
import {
  classRasterPaint,
  sharePaintColor,
  shareRasterPaint,
  statusRasterPaint,
} from '../rasterColor';
import { isPmtilesUrl } from '../rasterSource';
import {
  featureLayerSpecs,
  cardMinZoom,
  featureFilterOptions,
} from '../featureLayers';
import type { Catalog } from '../types';

/** A layer's subtitle and description, as the Landscape panel shows them. */
const layerInfo = (title: string) => {
  const info = catalog.layers.find(layer => layer.title === title)?.info;
  return { subtitle: info?.subtitle ?? '', content: info?.content ?? '' };
};

describe('layer catalog', () => {
  it('follows the JSON schema', () => {
    const ajv = new Ajv({ allErrors: true });
    const validate = ajv.compile(schema);
    const valid = validate(rawCatalog);
    // Show readable errors when a catalog edit is wrong
    expect(validate.errors ?? []).toEqual([]);
    expect(valid).toBe(true);
  });

  it('has unique layer ids and titles', () => {
    const ids = catalog.layers.map(layer => layer.id);
    const titles = catalog.layers.map(layer => layer.title);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('sets a raster toggle only on a raster layer that also has features', () => {
    catalog.layers
      .filter(layer => layer.tiles.rasterToggle)
      .forEach(layer => {
        expect(layer.tiles.type, layer.id).toBe('raster');
        expect(layer.tiles.url, layer.id).toBeTruthy();
        expect(layer.tiles.features?.length, layer.id).toBeGreaterThan(0);
      });
    expect(
      catalog.layers.filter(layer => layer.tiles.rasterToggle).map(l => l.id)
    ).toEqual(['energy']);
  });

  it('lists years in ascending order', () => {
    catalog.layers.forEach(layer => {
      const sorted = [...layer.years.available].sort((a, b) => a - b);
      expect(layer.years.available, layer.id).toEqual(sorted);
    });
  });

  it('gives every raster layer a tile URL with z, x and y, or one PMTiles archive', () => {
    catalog.layers
      .filter(layer => layer.tiles.type === 'raster')
      .forEach(layer => {
        const full = layer.tiles.url + (layer.tiles.query ?? '');
        if (isPmtilesUrl(full)) return;
        expect(full, layer.id).toContain('{z}');
        expect(full, layer.id).toContain('{x}');
        expect(full, layer.id).toContain('{y}');
        if (full.includes('nature-watch-tiles')) {
          expect(full, layer.id).toContain('?v=1');
        }
      });
  });

  it('keeps the declared source version in step with the tile URL', () => {
    catalog.layers
      .filter(layer => layer.source?.version)
      .forEach(layer => {
        const url =
          (layer.tiles.url ?? layer.tiles.features?.[0]?.url ?? '') +
          (layer.tiles.query ?? '');
        expect(url, layer.id).toContain(`/${layer.source?.version}/`);
      });
  });

  it('only refers to images registered in assets.ts', () => {
    catalog.layers.forEach(layer => {
      const keys = [
        layer.display.images?.visible,
        layer.display.images?.hidden,
        layer.info?.image,
      ].filter((key): key is string => !!key);
      keys.forEach(key => {
        expect(Object.keys(catalogImages), `${layer.id}: ${key}`).toContain(
          key
        );
      });
    });
  });

  it('rejects a misspelled field or a bad status', () => {
    const ajv = new Ajv({ allErrors: true });
    const validate = ajv.compile(schema);
    const broken = JSON.parse(JSON.stringify(rawCatalog));
    broken.layers[0].yeras = { available: [2020] };
    broken.layers[1].status = 'live';
    expect(validate(broken)).toBe(false);
    const messages = (validate.errors ?? []).map(error => error.message);
    expect(messages).toContain('must NOT have additional properties');
    expect(messages).toContain('must be equal to one of the allowed values');
  });

  it('derives the timeline range from published layers only', () => {
    const custom: Catalog = {
      schemaVersion: 1,
      timeline: { minYear: 2010 },
      groups: [{ id: 'threats', title: 'Threats' }],
      layers: [
        {
          id: 'a',
          title: 'A',
          group: 'threats',
          status: 'published',
          display: { buttonType: 'small' },
          tiles: { type: 'raster', url: 'https://example.com/{z}/{x}/{y}.png' },
          years: { available: [2015, 2020] },
        },
        {
          id: 'b',
          title: 'B',
          group: 'threats',
          status: 'coming-soon',
          display: { buttonType: 'small' },
          tiles: { type: 'raster', url: 'https://example.com/{z}/{x}/{y}.png' },
          years: { available: [2030] },
        },
      ],
    };
    expect(getTimelineRange(custom)).toEqual({ min: 2010, max: 2020 });
  });

  it('builds one map layer per catalog layer, hidden by default', () => {
    const layers = buildMapLayers(catalog);
    expect(layers.map(layer => layer.title)).toEqual(
      catalog.layers.map(layer => layer.title)
    );
    layers.forEach(layer => {
      expect(layer.visible).toBe(false);
      expect(layer.opacity).toBe(100);
    });
  });

  it('lists the published layers with their years and source for About, never a coming-soon one', () => {
    const rows = buildSourceRows(catalog);
    const titles = rows.map(row => row.title);
    expect(titles).not.toContain('All');
    expect(titles).not.toContain('Bare');
    expect(titles).not.toContain('Rivers');
    expect(rows.find(row => row.title === 'Built')?.years).toBe('2023');
    expect(rows.find(row => row.title === 'Fire')?.years).toBe('2016–2025');
    expect(rows.find(row => row.title === 'Crops')?.source.url).toBe(
      'https://glad.umd.edu/dataset/annual-croplands'
    );
    expect(yearSpan([2015, 2020])).toBe('2015, 2020');
  });

  it('passes the tile zoom limit and resampling on to the map layer', () => {
    const fire = catalog.layers.find(layer => layer.id === 'fire');
    expect(fire?.tiles.maxzoom).toBe(9);
    const layers = buildMapLayers(catalog);
    const fireLayer = layers.find(layer => layer.title === fire?.title);
    expect(fireLayer?.max_zoom).toBe(9);
    expect(fireLayer?.resampling).toBe('nearest');
    // Layers that do not set them keep the Mapbox defaults
    const treeloss = layers.find(layer => layer.title === 'Treeloss');
    expect(treeloss?.max_zoom).toBeUndefined();
    expect(treeloss?.resampling).toBeUndefined();
  });

  it('rejects an impossible zoom limit or resampling mode', () => {
    const ajv = new Ajv({ allErrors: true });
    const validate = ajv.compile(schema);
    const broken = JSON.parse(JSON.stringify(rawCatalog));
    broken.layers[0].tiles.maxzoom = 40;
    broken.layers[1].tiles.resampling = 'cubic';
    expect(validate(broken)).toBe(false);
  });

  it('puts existing layers under Pressures and tree height under Environment', () => {
    expect(catalog.groups.map(group => group.title)).toEqual([
      'Pressures',
      'Environment',
    ]);
    const threats = catalog.layers
      .filter(layer => layer.group === 'threats')
      .map(layer => layer.id);
    const interest = catalog.layers
      .filter(layer => layer.group === 'interest')
      .map(layer => layer.id);
    expect(threats).toEqual([
      'all',
      'built',
      'treeloss',
      'fire',
      'bare',
      'mines',
      'cropland',
      'roads',
      'energy',
      'oil-and-gas',
      'water',
      'rivers',
    ]);
    expect(interest).toEqual(['tree-height']);
    catalog.layers.forEach(layer => {
      expect(catalog.groups.map(group => group.id)).toContain(layer.group);
    });
  });

  it('keeps 2020 tree height visible for earlier and later timeline years', () => {
    const height = catalog.layers.find(layer => layer.id === 'tree-height');
    expect(height?.status).toBe('published');
    expect(height?.years).toEqual({ available: [2020], meaning: 'static' });
    expect(height?.tiles.url).toBe(
      'https://tiles.globalforestwatch.org/umd_tree_cover_height_2020/v2022/tch_3/{z}/{x}/{y}.png'
    );
    expect(height?.display.icon).toBe('mdi-tree');
    expect(height?.display.tooltip).toBe('2020');
    expect(resolveLayerYear([2020], 2016, 'static')).toBe(2020);
    expect(resolveLayerYear([2020], 2020, 'static')).toBe(2020);
    expect(resolveLayerYear([2020], 2025, 'static')).toBe(2020);
    // A snapshot layer shows its first year before it
    expect(resolveLayerYear([2023], 2016, 'snapshot')).toBe(2023);
    // An annual or cumulative layer still stays off before its first year
    expect(resolveLayerYear([2016, 2017], 2015, 'annual')).toBeNull();
    expect(resolveLayerYear([2016, 2017], 2015)).toBeNull();
    // Later years still fall back to the latest earlier year
    expect(resolveLayerYear([2015, 2019], 2025, 'snapshot')).toBe(2019);
    // Dams already list the early years, so static does not change that match
    expect(
      resolveLayerYear(
        [2016, 2017, 2018, 2019, 2020, 2021, 2022],
        2018,
        'static'
      )
    ).toBe(2018);

    const layers = buildMapLayers(catalog);
    const heightLayer = layers.find(layer => layer.title === 'Tree height');
    expect(heightLayer?.group).toBe('interest');
    expect(heightLayer?.tooltip).toBe('2020');
    expect(heightLayer?.year_meaning).toBe('static');
    expect(heightLayer?.active).toBe(true);
    const info = catalog.layers.find(entry => entry.title === 'Tree height')
      ?.info?.content;
    expect(
      buildSourceRows(catalog).find(row => row.title === 'Tree height')?.years
    ).toBe('2020');
    expect(info).toContain('3 m');
    expect(info).toContain('30 m');
    expect(info).toContain('v2022');
    expect(info).toContain('CC BY 4.0');
  });

  it('paints cropland share tiles graded below zoom 11 and solid from it', () => {
    const layer = catalog.layers.find(entry => entry.id === 'cropland');
    expect(layer?.title).toBe('Crops');
    expect(layer?.status).toBe('published');
    expect(layer?.years).toEqual({
      available: [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024],
      meaning: 'annual',
    });
    expect(layer?.tiles).toMatchObject({
      url: 'https://storage.googleapis.com/nature-watch-tiles/cropland/',
      query: '{year}/v4/cropland.pmtiles',
      maxzoom: 11,
      tileSize: 512,
      resampling: 'nearest',
      sharePaint: {
        color: '#e59139',
        colorSatellite: '#f49a3c',
        steps: 7,
        solidZoom: 11,
      },
    });
    expect(layer?.tiles.colorClasses).toBeUndefined();
    expect(
      sharePaintColor(
        layer?.tiles.sharePaint ?? { color: '', steps: 1, solidZoom: 0 },
        false
      )
    ).toBe('#e59139');
    expect(
      sharePaintColor(
        layer?.tiles.sharePaint ?? { color: '', steps: 1, solidZoom: 0 },
        true
      )
    ).toBe('#f49a3c');
    const crops = buildMapLayers(catalog).find(
      entry => entry.title === 'Crops'
    );
    if (!crops) throw new Error('Crops is missing');
    const archive = (year: number) =>
      `https://storage.googleapis.com/nature-watch-tiles/cropland/${year}/v4/cropland.pmtiles`;
    for (let year = 2015; year <= 2024; year += 1) {
      expect(layerUrl(crops, year)).toBe(archive(year));
      expect(isPmtilesUrl(layerUrl(crops, year))).toBe(true);
    }
    expect(layerUrl(crops, 2025)).toBe(archive(2024));

    const paint = shareRasterPaint(
      layer?.tiles.sharePaint ?? {
        color: '#e59139',
        steps: 7,
        solidZoom: 11,
      }
    );
    expect(paint.solidZoom).toBe(11);
    expect(paint.graded['raster-color-mix']).toEqual([255, 0, 0, 0]);
    expect(paint.graded['raster-color-range']).toEqual([0, 255]);
    expect(paint.graded['raster-fade-duration']).toBe(0);
    expect(paint.graded['raster-color']).toEqual([
      'interpolate',
      ['linear'],
      ['raster-value'],
      0,
      'rgba(229,145,57,0)',
      5,
      'rgba(229,145,57,0.30714285714285716)',
      21,
      'rgba(229,145,57,0.41428571428571426)',
      47,
      'rgba(229,145,57,0.5214285714285714)',
      83,
      'rgba(229,145,57,0.6285714285714286)',
      130,
      'rgba(229,145,57,0.7357142857142858)',
      187,
      'rgba(229,145,57,0.8428571428571427)',
      255,
      'rgba(229,145,57,0.95)',
    ]);
    expect(paint.solid?.['raster-color']).toEqual([
      'step',
      ['raster-value'],
      'rgba(229,145,57,0)',
      128,
      'rgba(229,145,57,1)',
    ]);

    const mapLayer = buildMapLayers(catalog).find(
      entry => entry.title === 'Crops'
    );
    expect(mapLayer?.share_paint).toEqual({
      color: '#e59139',
      colorSatellite: '#f49a3c',
      steps: 7,
      solidZoom: 11,
    });
    expect(mapLayer?.tile_size).toBe(512);
    expect(mapLayer?.max_zoom).toBe(11);
    expect(mapLayer?.resampling).toBe('nearest');
    expect(mapLayer?.tooltip).toBeUndefined();
    const info = layer?.info?.content;
    expect(
      buildSourceRows(catalog).find(row => row.title === 'Crops')?.years
    ).toBe('2015–2024');
    expect(info).toContain('approved correction');
    expect(info).toContain('Faint orange');
    expect(info).toContain('From zoom 11');
  });

  it('paints roads share below zoom 11 and road levels from it', () => {
    const layer = catalog.layers.find(entry => entry.id === 'roads');
    expect(layer?.title).toBe('Transport');
    expect(layer?.group).toBe('threats');
    expect(layer?.status).toBe('published');
    expect(layer?.years).toEqual({ available: [2025], meaning: 'snapshot' });
    expect(layer?.source?.version).toBe('v1');
    expect(layer?.display.tooltip).toContain('2026-10-21.0');
    expect(layer?.tiles).toMatchObject({
      url: 'https://storage.googleapis.com/nature-watch-tiles/roads/2026-10/v1/roads.pmtiles',
      maxzoom: 11,
      tileSize: 512,
      resampling: 'nearest',
      sharePaint: { steps: 8, solidZoom: 11, minOpacity: 0.05 },
    });
    const spec = layer?.tiles.sharePaint;
    if (!spec) throw new Error('roads has no sharePaint');
    expect(spec.colorSatellite).toBeDefined();
    expect(spec.colorSatellite).not.toBe(spec.color);

    // red = level × 4 + surface: levels 1–4, surface 0 unknown, 1 paved, 2 unpaved
    const classes = spec.solidClasses ?? [];
    expect(classes.map(entry => entry.value)).toEqual([
      4, 5, 6, 8, 9, 10, 12, 13, 14, 16, 17, 18,
    ]);
    const opacity = (level: number, surface: number) =>
      classes.find(entry => entry.value === level * 4 + surface)?.opacity ?? 0;
    for (let level = 1; level <= 4; level++) {
      expect(opacity(level, 1)).toBeGreaterThan(opacity(level, 0));
      expect(opacity(level, 0)).toBeGreaterThan(opacity(level, 2));
      if (level > 1) {
        for (let surface = 0; surface <= 2; surface++) {
          expect(opacity(level, surface)).toBeGreaterThan(
            opacity(level - 1, surface)
          );
        }
      }
    }
    expect(opacity(4, 1)).toBe(1);

    const paint = shareRasterPaint({ ...spec, color: '#000000' });
    expect(paint.solidZoom).toBe(11);
    const graded = paint.graded['raster-color'];
    expect(graded.slice(0, 5)).toEqual([
      'interpolate',
      ['linear'],
      ['raster-value'],
      0,
      'rgba(0,0,0,0)',
    ]);
    expect(graded.slice(5, 7)).toEqual([4, 'rgba(0,0,0,0.16249999999999998)']);
    expect(graded.slice(-2)).toEqual([255, 'rgba(0,0,0,0.95)']);
    expect(paint.solid?.['raster-color-range']).toEqual([0, 18]);
    expect(paint.solid?.['raster-color']).toEqual([
      'step',
      ['raster-value'],
      'rgba(0,0,0,0)',
      ...classes.flatMap(entry => [
        entry.value - 0.5,
        `rgba(0,0,0,${entry.opacity})`,
      ]),
    ]);

    const mapLayer = buildMapLayers(catalog).find(
      entry => entry.title === 'Transport'
    );
    expect(mapLayer?.share_paint).toEqual(spec);
    const card = layerInfo('Transport');
    expect(card?.subtitle).toContain('2026-10-21.0');
    expect(card?.content).toContain('OpenStreetMap contributors');
    expect(card?.content).toContain('Overture Maps Foundation');
    expect(card?.content).toContain('ODbL');
  });

  it('draws railways above roads, by status at every zoom', () => {
    const layer = catalog.layers.find(entry => entry.id === 'roads');
    const overlays = layer?.tiles.overlays ?? [];
    expect(overlays).toHaveLength(1);
    const [rail] = overlays;
    expect(rail).toMatchObject({
      url: 'https://storage.googleapis.com/nature-watch-tiles/railways/2026-10/v1/railways.pmtiles',
      maxzoom: 11,
      tileSize: 512,
      resampling: 'nearest',
      statusPaint: { steps: 8 },
    });
    expect(isPmtilesUrl(rail.url)).toBe(true);
    // Working, disused, abandoned: weaker in that order, in the same colour.
    const statuses = rail.statusPaint.statuses;
    expect(statuses.map(entry => entry.value)).toEqual([3, 2, 1]);
    expect(statuses.map(entry => entry.label)).toEqual([
      'Working',
      'Disused',
      'Abandoned',
    ]);
    expect(statuses[0].opacity).toBeGreaterThan(statuses[1].opacity);
    expect(statuses[1].opacity).toBeGreaterThan(statuses[2].opacity);
    statuses.forEach(entry => {
      expect(entry.colorSatellite).toBeDefined();
      expect(entry.colorSatellite).not.toBe(entry.color);
    });

    const mapLayer = buildMapLayers(catalog).find(
      entry => entry.title === 'Transport'
    );
    expect(mapLayer?.overlays).toEqual(overlays);
    const card = layerInfo('Transport');
    expect(card?.content).toContain('Railways');
    expect(card?.content).toContain('abandoned');
  });

  it('paints status tiles: red = status × 16 + shade, clear elsewhere', () => {
    const paint = statusRasterPaint(
      {
        steps: 2,
        minOpacity: 0.5,
        statuses: [
          { value: 3, color: '#000000', colorSatellite: '#ffffff', opacity: 1 },
          { value: 1, color: '#000000', opacity: 0.4 },
        ],
      },
      false
    );
    expect(paint['raster-color-range']).toEqual([0, 255]);
    expect(paint['raster-color']).toEqual([
      'step',
      ['raster-value'],
      'rgba(0,0,0,0)',
      16.5,
      'rgba(0,0,0,0.341)',
      17.5,
      'rgba(0,0,0,0.4)',
      18.5,
      'rgba(0,0,0,0)',
      48.5,
      'rgba(0,0,0,0.854)',
      49.5,
      'rgba(0,0,0,1)',
      50.5,
      'rgba(0,0,0,0)',
    ]);
    const satellite = statusRasterPaint(
      {
        steps: 1,
        minOpacity: 0,
        statuses: [
          { value: 3, color: '#000000', colorSatellite: '#ffffff', opacity: 1 },
        ],
      },
      true
    );
    expect(satellite['raster-color']).toContain('rgba(255,255,255,1)');
  });

  it('paints power lines like roads and draws power sites above them', () => {
    const layer = catalog.layers.find(entry => entry.id === 'energy');
    expect(layer?.title).toBe('Energy');
    expect(layer?.group).toBe('threats');
    expect(layer?.status).toBe('published');
    expect(layer?.years).toEqual({ available: [2025], meaning: 'snapshot' });
    expect(layer?.display.tooltip).toContain('2026-10-21.0');
    expect(layer?.tiles).toMatchObject({
      type: 'raster',
      url: 'https://storage.googleapis.com/nature-watch-tiles/energy/2026-10/v1/power-lines.pmtiles',
      maxzoom: 11,
      tileSize: 512,
      resampling: 'nearest',
      sharePaint: { steps: 8, solidZoom: 11 },
    });
    const spec = layer?.tiles.sharePaint;
    if (!spec) throw new Error('energy has no sharePaint');
    expect(spec.colorSatellite).toBeDefined();
    expect(spec.colorSatellite).not.toBe(spec.color);
    // red = voltage class × 4, classes 1–4, darker for higher voltage
    const classes = spec.solidClasses ?? [];
    expect(classes.map(entry => entry.value)).toEqual([4, 8, 12, 16]);
    classes.slice(1).forEach((entry, index) => {
      expect(entry.opacity).toBeGreaterThan(classes[index].opacity);
    });
    expect(classes[3].opacity).toBe(1);
    // Distinct from the other grey and black layers
    const others = catalog.layers
      .filter(entry => entry.id !== 'energy')
      .flatMap(entry => [
        entry.tiles.sharePaint?.color,
        entry.tiles.sharePaint?.colorSatellite,
      ]);
    expect(others).not.toContain(spec.color);
    expect(others).not.toContain(spec.colorSatellite);

    const parts = layer?.tiles.features;
    if (!parts) throw new Error('energy has no features');
    expect(parts).toHaveLength(1);
    const features = parts[0];
    expect(features).toMatchObject({
      url: 'https://storage.googleapis.com/nature-watch-tiles/energy/2026-10/v1/power-sites.pmtiles',
      sourceLayer: 'sites',
      minzoom: 2,
      maxzoom: 14,
      pointMaxZoom: 9,
      groupProperty: 'group',
    });
    // The recipe's group_order, dirtiest first, then substations
    expect(features.groups.map(group => group.id)).toEqual([
      'coal',
      'fossil',
      'nuclear',
      'bio_waste',
      'hydro',
      'wind',
      'solar',
      'other',
      'storage',
      'substation',
    ]);
    // Few hues, told apart by shade: other, storage and substations share one grey
    const colors = new Set(features.groups.map(group => group.color));
    expect(colors.size).toBe(8);
    expect(features.card.title).toBe('name');
    expect(features.card.osmId).toBe('osm_id');
    expect(features.card.rows.map(row => row.property)).toEqual([
      'group',
      'operator',
      'source',
      'method',
      'output',
      'voltage',
      'start_date',
      'area_m2',
    ]);

    const mapLayer = buildMapLayers(catalog).find(
      entry => entry.title === 'Energy'
    );
    expect(mapLayer?.share_paint).toEqual(spec);
    expect(mapLayer?.features).toEqual(parts);
    const card = layerInfo('Energy');
    expect(card?.subtitle).toContain('2026-10-21.0');
    expect(card?.content).toContain('OpenStreetMap contributors');
    expect(card?.content).toContain('Overture Maps Foundation');
    expect(card?.content).toContain('ODbL');
    ['Coal', 'Oil and gas', 'Nuclear', 'Hydro', 'Wind', 'Solar'].forEach(
      label => expect(card?.content).toContain(label)
    );
    expect(card?.content).toContain('Other, storage and substations');
  });

  it('rejects a features block without its groups or with a bad colour', () => {
    const ajv = new Ajv({ allErrors: true });
    const validate = ajv.compile(schema);
    const copy = () => JSON.parse(JSON.stringify(rawCatalog)) as Catalog;
    const energy = (source: Catalog) =>
      source.layers.find(entry => entry.id === 'energy')!;
    const noGroups = copy();
    delete (energy(noGroups).tiles.features![0] as { groups?: unknown }).groups;
    expect(validate(noGroups)).toBe(false);
    const badColour = copy();
    energy(badColour).tiles.features![0].groups[0].color = 'black';
    expect(validate(badColour)).toBe(false);
    const water = (source: Catalog) =>
      source.layers.find(entry => entry.id === 'water')!;
    const noParts = copy();
    delete water(noParts).tiles.features;
    expect(validate(noParts)).toBe(false);
    const badWidth = copy();
    water(badWidth).tiles.features![0].lineWidth = [[10, 2]];
    expect(validate(badWidth)).toBe(false);
  });

  it('draws water from one vector archive in three parts', () => {
    const layer = catalog.layers.find(entry => entry.id === 'water');
    // Titled Dams on the map; the id stays water, as stored corrections name it
    expect(layer?.title).toBe('Dams');
    expect(layer?.group).toBe('threats');
    expect(layer?.status).toBe('published');
    expect(layer?.display.icon).toBe('mdi-waves');
    expect(layer?.years).toEqual({
      available: [
        2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025,
      ],
      meaning: 'cumulative',
    });
    expect(layer?.display.tooltip).toContain('Global Dam Watch v1.0');
    expect(layer?.display.tooltip).toContain('2026-10-21.0');
    expect(layer?.tiles.type).toBe('vector');
    expect(layer?.tiles.url).toBeUndefined();
    const parts = layer?.tiles.features ?? [];
    const url =
      'https://storage.googleapis.com/nature-watch-tiles/water/2026-10/v6/water.pmtiles';
    parts.forEach(part => expect(part.url).toBe(url));
    // The first part draws on top: dams above reservoirs above works
    expect(parts.map(part => part.sourceLayer)).toEqual([
      'dams',
      'reservoirs',
      'works',
    ]);
    const [dams, reservoirs, works] = parts;
    // Dams are dots to zoom 9 and shapes after; reservoirs and works are shapes at every zoom
    expect(dams).toMatchObject({ minzoom: 2, maxzoom: 13, pointMaxZoom: 9 });
    // A click opens a dam's card at any zoom, and a water work's from zoom 10
    expect(cardMinZoom(dams)).toBe(2);
    expect(reservoirs.pointMaxZoom).toBeUndefined();
    expect(cardMinZoom(reservoirs)).toBe(2);
    // Dams and reservoirs are dated; water works show in every year
    expect(parts.map(part => part.yearProperty)).toEqual([
      'since',
      'since',
      undefined,
    ]);
    expect(works).toMatchObject({ minzoom: 6, groupProperty: 'kind' });
    expect(cardMinZoom(works)).toBe(10);
    expect(dams.lineWidth).toBeDefined();
    expect(works.lineWidth).toBeDefined();
    expect(reservoirs.lineWidth).toBeUndefined();
    expect(parts.flatMap(part => part.groups.map(group => group.id))).toEqual([
      'dam',
      'reservoir',
      'canal',
      'weir',
      'pipeline',
      'wastewater',
    ]);
    // One blue for every kind, told apart by shape, with a toggle per kind
    const colors = parts.flatMap(part => part.groups.map(group => group.color));
    expect(new Set(colors)).toEqual(new Set(['#3182bd']));
    parts.forEach(part => {
      expect(part.toggleEach).toBe(true);
      // Half a pixel smaller than Energy's dots
      expect(part.dotRadius).toBe(1.5);
    });
    expect(featureFilterOptions(parts).map(option => option.label)).toEqual([
      'Dam',
      'Reservoir',
      'Canal',
      'Weir',
      'Water pipeline',
      'Wastewater pond',
    ]);
    // A dam's dot, wall and reservoir share one card, read from the dams table
    expect(dams.card).toEqual(reservoirs.card);
    expect(dams.card.record).toBe('dams');
    expect(works.card.record).toBeUndefined();
    expect(dams.card.rows.map(row => row.property)).toEqual([
      'built',
      'year_source',
      'barrier',
      'other_names',
      'river',
      'country',
      'height_m',
      'capacity_mcm',
      'area_km2',
      'power_mw',
      'main_use',
      'operator',
      'owner',
    ]);
    expect(works.card.rows.map(row => row.property)).toEqual([
      'kind',
      'operator',
      'usage',
      'location',
    ]);
    [dams, works].forEach(part => {
      expect(part.card.title).toBe('name');
      expect(part.card.osmId).toBe('osm_id');
    });

    const mapLayer = buildMapLayers(catalog).find(
      entry => entry.title === 'Dams'
    );
    expect(mapLayer?.type).toBe('vector');
    expect(mapLayer?.url).toBe('');
    expect(mapLayer?.features).toEqual(parts);
    const card = layerInfo('Dams');
    expect(card?.subtitle).toContain('Global Dam Watch v1.0');
    expect(card?.subtitle).toContain('2026-10-21.0');
    expect(card?.content).toContain('CC BY 4.0');
    expect(card?.content).toContain('OpenStreetMap contributors');
    expect(card?.content).toContain('ODbL');
  });

  it('gives every point size rising zoom stops, as Mapbox requires', () => {
    catalog.layers.forEach(layer =>
      featureLayerSpecs('X', layer.tiles.features ?? [], false, 1).forEach(
        spec => {
          const radius = (spec.paint as Record<string, unknown>)[
            'circle-radius'
          ];
          if (!Array.isArray(radius)) return;
          const zooms = radius.slice(3).filter((_, index) => index % 2 === 0);
          expect(zooms, spec.id).toEqual(
            [...new Set(zooms)].sort((a, b) => Number(a) - Number(b))
          );
        }
      )
    );
  });

  it('has no Dams layer or circle tiles left', () => {
    expect(catalog.layers.map(layer => layer.id)).not.toContain('dams');
    expect(JSON.stringify(rawCatalog)).not.toContain('dam-test-tiles');
    catalog.layers.forEach(layer => {
      expect(layer.tiles.type, layer.id).not.toBe('circle');
    });
  });

  it('draws mines from one vector archive, filtered by the timeline year', () => {
    const layer = catalog.layers.find(entry => entry.id === 'mines');
    expect(layer?.title).toBe('Mines');
    expect(layer?.group).toBe('threats');
    expect(layer?.status).toBe('published');
    expect(layer?.display.icon).toBe('mdi-shovel');
    // On the main timeline: every year from 2015 shows the mines dated by then
    expect(layer?.years).toEqual({
      available: [
        2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025,
      ],
      meaning: 'cumulative',
      since: 1990,
    });
    expect(layer?.display.tooltip).toContain('Tang and Werner 2023');
    expect(layer?.display.tooltip).toContain('Xu et al. 2026');
    expect(layer?.display.tooltip).toContain('2026-10-21.0');
    expect(layer?.tiles.type).toBe('vector');
    expect(layer?.tiles.url).toBeUndefined();
    const parts = layer?.tiles.features ?? [];
    expect(parts).toHaveLength(1);
    const [mines] = parts;
    expect(mines).toMatchObject({
      url: 'https://storage.googleapis.com/nature-watch-tiles/mines/2026-10/v1/mines.pmtiles',
      sourceLayer: 'mines',
      minzoom: 2,
      maxzoom: 13,
      pointMaxZoom: 7,
      groupProperty: 'kind',
      yearProperty: 'since',
      toggleEach: true,
    });
    expect(cardMinZoom(mines)).toBe(10);
    expect(mines.lineWidth).toBeUndefined();
    expect(mines.groups.map(group => group.id)).toEqual([
      'mine',
      'quarry',
      'mine_waste',
      'ash',
      'landfill',
    ]);
    // One rust red for every kind, lighter on satellite, with a toggle per kind
    mines.groups.forEach(group => {
      expect(group.color).toBe('#9c3d26');
      expect(group.colorSatellite).toBe('#e8866a');
    });
    expect(featureFilterOptions(parts).map(option => option.label)).toEqual([
      'Mine',
      'Quarry',
      'Mine waste',
      'Ash dump',
      'Landfill',
    ]);
    expect(mines.card.title).toBe('names');
    expect(mines.card.rows.map(row => row.property)).toEqual([
      'kind',
      'since',
      'operators',
      'resources',
      'area_km2',
      'sources',
    ]);
    const since = mines.card.rows.find(row => row.property === 'since');
    expect(since?.missing).toBe('Not dated');
    const sources = mines.card.rows.find(row => row.property === 'sources');
    expect(sources?.format).toBe('bits');
    expect(Object.keys(sources?.values ?? {})).toEqual([
      '1',
      '2',
      '4',
      '8',
      '16',
      '32',
    ]);
    // Only Mines and Oil and gas filter by year
    catalog.layers
      .filter(entry => !['mines', 'oil-and-gas', 'water'].includes(entry.id))
      .flatMap(entry => entry.tiles.features ?? [])
      .forEach(part => expect(part.yearProperty).toBeUndefined());

    const mapLayer = buildMapLayers(catalog).find(
      entry => entry.title === 'Mines'
    );
    expect(mapLayer?.type).toBe('vector');
    expect(mapLayer?.features).toEqual(parts);
    const card = layerInfo('Mines');
    expect(card?.subtitle).toContain('Xu et al. 2026');
    expect(card?.content).toContain('CC BY 4.0');
    expect(card?.content).toContain('OpenStreetMap contributors');
    expect(card?.content).toContain('ODbL');
    // The Stamen placeholder is gone
    expect(JSON.stringify(layer)).not.toContain('stamen');
  });

  it('draws oil and gas from one vector archive in three parts', () => {
    const layer = catalog.layers.find(entry => entry.id === 'oil-and-gas');
    expect(layer?.title).toBe('Oil and gas');
    expect(layer?.group).toBe('threats');
    expect(layer?.status).toBe('published');
    expect(layer?.display.icon).toBe('mdi-oil');
    expect(layer?.years).toEqual({
      available: [
        2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025,
      ],
      meaning: 'cumulative',
      since: 1900,
    });
    expect(layer?.display.tooltip).toContain('Global Energy Monitor');
    expect(layer?.display.tooltip).toContain('OGIM v3.1');
    expect(layer?.display.tooltip).toContain('2026-10-21.0');
    expect(layer?.tiles.type).toBe('vector');
    expect(layer?.tiles.url).toBeUndefined();
    const parts = layer?.tiles.features ?? [];
    const url =
      'https://storage.googleapis.com/nature-watch-tiles/oil-gas/2026-10/v1/oil-gas.pmtiles';
    expect(parts.map(part => part.sourceLayer)).toEqual([
      'pipelines',
      'sites',
      'wells',
    ]);
    const [pipelines, sites, wells] = parts;
    parts.forEach(part => {
      expect(part.url).toBe(url);
      expect(part.maxzoom).toBe(13);
      expect(part.pointMaxZoom).toBeUndefined();
      expect(part.yearProperty).toBe('since');
      expect(cardMinZoom(part)).toBe(10);
    });
    // Pipelines and sites at every zoom, wells from zoom 9
    expect(parts.map(part => part.minzoom)).toEqual([2, 2, 9]);
    expect(pipelines.lineWidth).toBeDefined();
    expect(sites.lineWidth).toBeUndefined();
    expect(wells.lineWidth).toBeUndefined();
    // Proposed lines and GEM units are drawn dashed or as rings; wells are never proposed
    expect(pipelines.proposedProperty).toBe('proposed');
    expect(sites.proposedProperty).toBe('proposed');
    expect(wells.proposedProperty).toBeUndefined();
    expect(sites.groupProperty).toBe('kind');
    // The kinds of the oil-gas-sites sprout, wells apart
    expect(sites.groups.map(group => group.id)).toEqual([
      'flare',
      'refinery',
      'lng',
      'processing',
      'compressor',
      'terminal',
      'platform',
      'station',
      'injection',
      'tank_battery',
    ]);
    // One slate for every kind, lighter on satellite, with four toggles
    parts.forEach(part =>
      part.groups.forEach(group => {
        expect(group.color).toBe('#3e5566');
        expect(group.colorSatellite).toBe('#c9d6df');
      })
    );
    const facilities = sites.groups.filter(group => group.id !== 'flare');
    facilities.forEach(group => expect(group.toggleLabel).toBe('Facilities'));
    expect(pipelines.groups[0].toggleLabel).toBe('Pipelines');
    expect(sites.groups[0].toggleLabel).toBe('Flares');
    expect(wells.groups[0].toggleLabel).toBe('Wells');
    // Sites stay small until the card zoom
    expect(sites.pointRadius).toEqual([
      [2, 1],
      [9, 1.5],
      [10, 3],
      [14, 6],
    ]);
    catalog.layers
      .filter(entry => !['oil-and-gas', 'water'].includes(entry.id))
      .flatMap(entry => entry.tiles.features ?? [])
      .forEach(part => expect(part.pointRadius).toBeUndefined());
    expect(featureFilterOptions(parts).map(option => option.label)).toEqual([
      'Pipelines',
      'Flares',
      'Facilities',
      'Wells',
    ]);
    expect(pipelines.card.rows.map(row => [row.property, row.label])).toEqual([
      ['kind', 'Kind'],
      ['kind', 'Use'],
      ['fuel', 'Carries'],
      ['status', 'Status'],
      ['owner', 'Owner'],
      ['parent', 'Parent company'],
      ['since', 'Start year'],
      ['source', 'Source'],
    ]);
    expect(sites.card.rows.map(row => row.property)).toEqual([
      'kind',
      'status',
      'operator',
      'owner',
      'since',
      'source',
    ]);
    expect(wells.card.rows.map(row => [row.property, row.label])).toEqual([
      ['kind', 'Kind'],
      ['status', 'Status'],
      ['operator', 'Operator'],
      ['since', 'Spud year'],
    ]);
    parts.forEach(part => {
      const since = part.card.rows.find(row => row.property === 'since');
      expect(since?.missing).toBe('Not dated');
      const status = part.card.rows.find(row => row.property === 'status');
      expect(status?.values?.construction).toBe('Under construction');
      expect(status?.values?.PRODUCING).toBe('Producing');
    });
    // Only Oil and gas draws proposed features, or shares a labelled toggle
    catalog.layers
      .filter(entry => entry.id !== 'oil-and-gas')
      .flatMap(entry => entry.tiles.features ?? [])
      .forEach(part => {
        expect(part.proposedProperty).toBeUndefined();
        part.groups.forEach(group => expect(group.toggleLabel).toBeUndefined());
      });

    const mapLayer = buildMapLayers(catalog).find(
      entry => entry.title === 'Oil and gas'
    );
    expect(mapLayer?.type).toBe('vector');
    expect(mapLayer?.features).toEqual(parts);
    const card = layerInfo('Oil and gas');
    expect(card?.subtitle).toContain('OGIM v3.1');
    expect(card?.content).toContain('Global Energy Monitor');
    expect(card?.content).toContain('CC BY 4.0');
    expect(card?.content).toContain('OpenStreetMap contributors');
    expect(card?.content).toContain('ODbL');
  });

  it('paints built share graded at every zoom from the buildings archive', () => {
    const layer = catalog.layers.find(entry => entry.id === 'built');
    expect(layer?.title).toBe('Built');
    expect(layer?.group).toBe('threats');
    expect(layer?.status).toBe('published');
    expect(layer?.years).toEqual({ available: [2023], meaning: 'snapshot' });
    expect(layer?.source?.version).toBe('v1');
    expect(layer?.tiles).toMatchObject({
      url: 'https://storage.googleapis.com/nature-watch-tiles/buildings/2023/v1/buildings.pmtiles',
      maxzoom: 12,
      tileSize: 512,
      resampling: 'nearest',
      sharePaint: { steps: 7, minOpacity: 0.2 },
    });
    const spec = layer?.tiles.sharePaint;
    if (!spec) throw new Error('built has no sharePaint');
    expect(spec.solidZoom).toBeUndefined();
    expect(spec.solidClasses).toBeUndefined();
    expect(spec.colorSatellite).toBeDefined();
    expect(spec.colorSatellite).not.toBe(spec.color);
    expect(layer?.display.color).toBe(spec.color);

    // Shade k of 7 stores red = 255 × (k / 7)², as the archive writes it.
    const paint = shareRasterPaint({ ...spec, color: '#000000' });
    expect(paint.solid).toBeUndefined();
    expect(paint.solidZoom).toBeUndefined();
    const graded = paint.graded['raster-color'];
    const reds = graded.slice(5).filter((_, i) => i % 2 === 0);
    expect(reds).toEqual([5, 21, 47, 83, 130, 187, 255]);
    expect(graded.slice(5, 7)).toEqual([5, 'rgba(0,0,0,0.30714285714285716)']);
    expect(graded.slice(-2)).toEqual([255, 'rgba(0,0,0,0.95)']);

    const mapLayer = buildMapLayers(catalog).find(
      entry => entry.title === 'Built'
    );
    expect(mapLayer?.share_paint).toEqual(spec);
    expect(mapLayer?.tile_size).toBe(512);
    expect(mapLayer?.max_zoom).toBe(12);
    const card = layerInfo('Built');
    expect(card?.content).toContain('Open Buildings 2.5D Temporal');
    expect(card?.content).toContain('TEMPO');
    expect(card?.content).toContain('CC BY 4.0');
    expect(card?.content).toContain('CDLA Permissive 2.0');
    expect(card?.content).not.toContain('GHSL');
  });

  it('still colours class-value tiles through classRasterPaint', () => {
    const paint = classRasterPaint([{ value: 1, color: '#e59139' }]);
    expect(paint['raster-color-mix']).toEqual([255, 0, 0, 0]);
    expect(paint['raster-fade-duration']).toBe(0);
    expect(paint['raster-color-range']).toEqual([0, 1]);
    expect(paint['raster-color']).toEqual([
      'step',
      ['raster-value'],
      'rgba(0,0,0,0)',
      0.5,
      '#e59139',
    ]);
  });

  it('only enables published layers', () => {
    const layers = buildMapLayers(catalog);
    catalog.layers.forEach((layer, index) => {
      expect(layers[index].active, layer.id).toBe(layer.status === 'published');
    });
  });
});

describe('layer corrections', () => {
  const layers = (rawCatalog as Catalog).layers;

  it('gives every published threat layer a corrections block, and no other layer', () => {
    layers.forEach(layer => {
      const expected =
        layer.group === 'threats' && layer.status === 'published';
      expect(Boolean(layer.corrections), layer.id).toBe(expected);
    });
  });

  it('asks for values only on actions the layer lists', () => {
    layers.forEach(layer => {
      const block = layer.corrections;
      if (!block?.values) return;
      block.values.forEach(value => {
        const asked = value.actions ?? ['add', 'reclassify'];
        expect(
          asked.some(action => block.actions.includes(action)),
          `${layer.id}.${value.id}`
        ).toBe(true);
      });
    });
  });

  it('asks for the kind of water on remove and add, and nothing on remove elsewhere', () => {
    const water = layers.find(layer => layer.id === 'water');
    expect(water?.corrections?.actions).toEqual(['remove', 'add']);
    const kind = water?.corrections?.values?.[0];
    expect(kind?.id).toBe('kind');
    expect(kind?.actions).toEqual(['remove', 'add']);
    // The kind names of the dams and water-works sprouts
    expect(kind?.options?.map(option => option.value)).toEqual([
      'reservoir',
      'dam',
      'canal',
      'weir',
      'pipeline',
      'wastewater',
    ]);
    // Roads and Crops ask for values only on add and reclassify, as before.
    layers
      .filter(layer => !['water', 'mines', 'oil-and-gas'].includes(layer.id))
      .forEach(layer => {
        (layer.corrections?.values ?? []).forEach(value => {
          expect(value.actions, layer.id).toBeUndefined();
        });
      });
  });

  it('asks for the kind of oil and gas feature on remove and add', () => {
    const layers = (rawCatalog as unknown as Catalog).layers;
    const layer = layers.find(entry => entry.id === 'oil-and-gas');
    expect(layer?.corrections?.actions).toEqual(['remove', 'add']);
    expect(layer?.corrections?.values).toHaveLength(1);
    const kind = layer?.corrections?.values?.[0];
    expect(kind?.id).toBe('kind');
    expect(kind?.label).toBe('Kind');
    expect(kind?.actions).toEqual(['remove', 'add']);
    // The same four kinds as the settings card's toggles
    expect(kind?.options).toEqual([
      { value: 'pipeline', label: 'Pipeline' },
      { value: 'well', label: 'Well' },
      { value: 'flare', label: 'Flare' },
      { value: 'facility', label: 'Facility' },
    ]);
  });

  it('asks for the kind of mine on add only, and nothing else', () => {
    const layers = (rawCatalog as unknown as Catalog).layers;
    const mines = layers.find(layer => layer.id === 'mines');
    expect(mines?.corrections?.actions).toEqual(['remove', 'add']);
    expect(mines?.corrections?.values).toHaveLength(1);
    const kind = mines?.corrections?.values?.[0];
    expect(kind?.id).toBe('kind');
    expect(kind?.actions).toEqual(['add']);
    // The kinds the archive and the sprout's seed record
    expect(kind?.options?.map(option => option.value)).toEqual([
      'mine',
      'quarry',
      'mine_waste',
      'ash',
      'landfill',
    ]);
  });

  it('keeps value ids and option values unique', () => {
    layers.forEach(layer => {
      const values = layer.corrections?.values ?? [];
      const ids = values.map(value => value.id);
      expect(new Set(ids).size, layer.id).toBe(ids.length);
      values.forEach(value => {
        const options = (value.options ?? []).map(option => option.value);
        expect(new Set(options).size, `${layer.id}.${value.id}`).toBe(
          options.length
        );
      });
    });
  });

  it('rejects an unknown action, or a value with both a kind and options', () => {
    const ajv = new Ajv({ allErrors: true });
    const validate = ajv.compile(schema);
    const broken = JSON.parse(JSON.stringify(rawCatalog));
    const roads = broken.layers.find(
      (layer: { id: string }) => layer.id === 'roads'
    );
    roads.corrections.actions.push('move');
    expect(validate(broken)).toBe(false);

    const both = JSON.parse(JSON.stringify(rawCatalog));
    const cropland = both.layers.find(
      (layer: { id: string }) => layer.id === 'cropland'
    );
    cropland.corrections.values[0].options = [
      { value: 0, label: 'None' },
      { value: 1, label: 'All' },
    ];
    expect(validate(both)).toBe(false);
  });
});
