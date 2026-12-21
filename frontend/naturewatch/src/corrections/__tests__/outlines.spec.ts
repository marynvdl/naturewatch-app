import { describe, expect, it } from 'vitest';
import type { StoredCorrection } from '@/corrections/api';
import type * as mapboxgl from 'mapbox-gl';
import { correctionAt, OUTLINE_FILL, outlineFeatures } from '../outlines';

/**
 * A stored correction.
 * @param id - Its id.
 * @param status - Its review status.
 */
function stored(
  id: string,
  status: StoredCorrection['status']
): StoredCorrection {
  return {
    id,
    layerId: 'cropland',
    layerVersion: 'v3',
    years: [2024],
    action: 'remove',
    value: null,
    note: null,
    groundInstead: null,
    photoPaths: [],
    status,
    reviewNote: null,
    createdAt: '2026-11-26T10:00:00Z',
    reviewedAt: null,
    geometry: {
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [31, -24],
            [31.1, -24],
            [31.1, -24.1],
            [31, -24],
          ],
        ],
      ],
    },
  };
}

describe('outlineFeatures', () => {
  it('marks the chosen correction', () => {
    const data = outlineFeatures(
      [stored('a', 'submitted'), stored('b', 'approved')],
      stored('b', 'approved')
    );
    expect(
      data.features.map(({ properties: { id, status, chosen } }) => ({
        id,
        status,
        chosen,
      }))
    ).toEqual([
      { id: 'a', status: 'submitted', chosen: false },
      { id: 'b', status: 'approved', chosen: true },
    ]);
    expect(data.features[0].properties.area).toBeGreaterThan(0);
  });

  it('adds a chosen rejected correction', () => {
    const data = outlineFeatures(
      [stored('a', 'submitted')],
      stored('r', 'rejected')
    );
    expect(data.features).toHaveLength(2);
    expect(data.features[1].properties).toMatchObject({
      id: 'r',
      status: 'rejected',
      chosen: true,
    });
  });
});

describe('correctionAt', () => {
  /**
   * A map that finds these outline features under any point.
   * @param drawn - Whether the outlines are drawn.
   * @param hits - The properties of the features found.
   */
  function fakeMap(drawn: boolean, hits: Record<string, unknown>[]) {
    return {
      getLayer: (id: string) => (drawn && id === OUTLINE_FILL ? {} : undefined),
      queryRenderedFeatures: () => hits.map(properties => ({ properties })),
    } as unknown as mapboxgl.Map;
  }

  it('chooses the smallest correction under the point', () => {
    const map = fakeMap(true, [
      { id: 'big', area: 5000 },
      { id: 'small', area: 20 },
      { id: 'middle', area: 300 },
    ]);
    expect(correctionAt(map, [0, 0])).toBe('small');
  });

  it('finds none when the outlines are not drawn, or none is there', () => {
    expect(correctionAt(fakeMap(false, [{ id: 'a', area: 1 }]), [0, 0])).toBe(
      null
    );
    expect(correctionAt(fakeMap(true, []), [0, 0])).toBeNull();
  });
});
