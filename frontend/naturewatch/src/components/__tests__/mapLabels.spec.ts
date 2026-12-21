import { describe, expect, it } from 'vitest';
import { isMapboxImagery, togglesWithLabels } from '../mapLabels';

const sources = {
  composite: { url: 'mapbox://mapbox.mapbox-streets-v8' },
  'mapbox://mapbox.satellite': { url: 'mapbox://mapbox.satellite' },
  Satellite: {},
  'places-tiles': {
    url: 'https://storage.googleapis.com/nature-watch-tiles/places/protected-areas/v1/places.pmtiles',
  },
  'correction-outlines': {},
  'measure-label-1': {},
  'mapbox-gl-draw-cold': {},
};

describe('togglesWithLabels', () => {
  it("shows and hides the basemap's labels and lines", () => {
    expect(
      togglesWithLabels({ type: 'symbol', source: 'composite' }, sources)
    ).toBe(true);
    expect(
      togglesWithLabels({ type: 'line', source: 'composite' }, sources)
    ).toBe(true);
  });

  it('leaves the lines and labels the app draws alone', () => {
    [
      'places-tiles',
      'correction-outlines',
      'measure-label-1',
      'mapbox-gl-draw-cold',
    ].forEach(source => {
      expect(togglesWithLabels({ type: 'line', source }, sources)).toBe(false);
      expect(togglesWithLabels({ type: 'symbol', source }, sources)).toBe(
        false
      );
    });
  });

  it('leaves fills, rasters, and sourceless layers alone', () => {
    expect(
      togglesWithLabels({ type: 'fill', source: 'composite' }, sources)
    ).toBe(false);
    expect(togglesWithLabels({ type: 'background' }, sources)).toBe(false);
  });
});

describe('isMapboxImagery', () => {
  it("removes the basemap's own satellite image", () => {
    expect(
      isMapboxImagery(
        { type: 'raster', source: 'mapbox://mapbox.satellite' },
        sources
      )
    ).toBe(true);
  });

  it('keeps the Google imagery and the rasters the app adds', () => {
    expect(
      isMapboxImagery({ type: 'raster', source: 'Satellite' }, sources)
    ).toBe(false);
    expect(
      isMapboxImagery({ type: 'raster', source: 'places-tiles' }, sources)
    ).toBe(false);
  });

  it('keeps the background and the basemap lines', () => {
    expect(isMapboxImagery({ type: 'background' }, sources)).toBe(false);
    expect(
      isMapboxImagery({ type: 'line', source: 'composite' }, sources)
    ).toBe(false);
  });
});
