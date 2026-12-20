import { describe, expect, it, vi } from 'vitest';
import type MapLayer from '@/interfaces/MapLayerInterface';
import type { CatalogFeatures } from '@/catalog/types';
import {
  formatCoordinates,
  itemTypeLabel,
  itemsAt,
  placesAt,
} from '../underCursor';

const mines: CatalogFeatures = {
  url: 'https://example.org/mines.pmtiles',
  sourceLayer: 'mines',
  minzoom: 2,
  maxzoom: 13,
  cardMinZoom: 10,
  groupProperty: 'kind',
  groups: [
    { id: 'mine', label: 'Mine', color: '#9c3d26', colorSatellite: '#e8866a' },
  ],
  card: { title: 'name', rows: [] },
} as unknown as CatalogFeatures;

const layers = [
  { title: 'Mines', type: 'vector', visible: true, features: [mines] },
] as unknown as MapLayer[];

/** A map that draws the given places and features at every point. */
function fakeMap(
  zoom: number,
  places: { layer: string; id: string; type?: string }[],
  features: Record<string, unknown>[] = []
) {
  const placeLayers = ['places-fill', 'recognitions-fill', 'ecoregions-fill'];
  return {
    getZoom: () => zoom,
    getLayer: vi.fn((id: string) => (placeLayers.includes(id) ? { id } : null)),
    getLayoutProperty: vi.fn(() => 'visible'),
    getStyle: () => ({
      layers: [{ id: 'Mines-features-fill', type: 'fill' }],
    }),
    queryRenderedFeatures: vi.fn(
      (_point: unknown, options: { layers: string[] }) =>
        options.layers.includes('places-fill')
          ? places.map(place => ({
              layer: { id: place.layer },
              properties: { id: place.id, place_type_id: place.type },
            }))
          : features.map(properties => ({
              layer: { id: 'Mines-features-fill' },
              sourceLayer: 'mines',
              properties,
            }))
    ),
  };
}

describe('placesAt', () => {
  it('puts parks and recognitions before the ecoregion under them, once each', () => {
    const map = fakeMap(6, [
      { layer: 'ecoregions-fill', id: 'eco' },
      { layer: 'places-fill', id: 'park' },
      { layer: 'recognitions-fill', id: 'ramsar', type: 'ramsar_site' },
      { layer: 'places-fill', id: 'park' },
    ]);
    expect(placesAt(map as never, { x: 1, y: 2 })).toEqual([
      { kind: 'place', id: 'park', type: 'conservation_area' },
      { kind: 'place', id: 'ramsar', type: 'ramsar_site' },
      { kind: 'place', id: 'eco', type: 'ecoregion' },
    ]);
  });

  it('finds nothing on open ground', () => {
    expect(placesAt(fakeMap(6, []) as never, { x: 1, y: 2 })).toEqual([]);
  });
});

describe('itemsAt', () => {
  const park = { layer: 'places-fill', id: 'park' };
  const mine = { kind: 'mine', name: 'Konkola' };

  it('lists the places, then the features whose cards open at this zoom', () => {
    const items = itemsAt(
      fakeMap(11, [park], [mine]) as never,
      { x: 1, y: 2 },
      layers,
      2025
    );
    expect(items.map(item => [item.kind, itemTypeLabel(item)])).toEqual([
      ['place', 'Conservation area'],
      ['feature', 'Mine'],
    ]);
    expect(items[1]).toMatchObject({ name: 'Konkola' });
  });

  it('leaves out a feature below its card zoom', () => {
    const items = itemsAt(
      fakeMap(8, [park], [mine]) as never,
      { x: 1, y: 2 },
      layers,
      2025
    );
    expect(items.map(item => item.kind)).toEqual(['place']);
  });

  it('leaves out a feature of a layer that is off', () => {
    const off = [{ ...layers[0], visible: false }] as MapLayer[];
    expect(
      itemsAt(fakeMap(11, [], [mine]) as never, { x: 1, y: 2 }, off, 2025)
    ).toEqual([]);
  });
});

describe('formatCoordinates', () => {
  it('writes the hemispheres', () => {
    expect(formatCoordinates(26.04, -15.21)).toBe('15.21000° S, 26.04000° E');
    expect(formatCoordinates(-3.5, 51)).toBe('51.00000° N, 3.50000° W');
  });
});
