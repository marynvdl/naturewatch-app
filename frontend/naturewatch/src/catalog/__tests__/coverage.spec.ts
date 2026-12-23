import { describe, expect, it } from 'vitest';
import {
  buildMapLayers,
  catalog,
  layerCoverage,
  resolveLayerYear,
  timelineRange,
} from '../index';

const years: number[] = [];
for (let year = timelineRange.min; year <= timelineRange.max; year += 1) {
  years.push(year);
}

const layers = buildMapLayers(catalog);
const layer = (title: string) => {
  const found = layers.find(entry => entry.title === title);
  if (!found) throw new Error(`No layer ${title}`);
  return found;
};
const at = (title: string, year: number) =>
  layerCoverage(layer(title), years).find(entry => entry.year === year);

describe('snapshot layers before their year', () => {
  it('shows the first year before it, that year at it, and it after', () => {
    expect(resolveLayerYear([2023], 2015, 'snapshot')).toBe(2023);
    expect(resolveLayerYear([2023], 2023, 'snapshot')).toBe(2023);
    expect(resolveLayerYear([2023], 2025, 'snapshot')).toBe(2023);
    expect(resolveLayerYear([2019, 2023], 2016, 'snapshot')).toBe(2019);
  });

  it('draws Built, Transport and Energy in every timeline year', () => {
    for (const title of ['Built', 'Transport', 'Energy']) {
      expect(
        layerCoverage(layer(title), years).every(e => e.kind !== 'none')
      ).toBe(true);
    }
  });
});

describe('layerCoverage', () => {
  it('carries Crops 2024 into 2025', () => {
    expect(at('Crops', 2024)).toEqual({ year: 2024, kind: 'data' });
    expect(at('Crops', 2025)).toEqual({
      year: 2025,
      kind: 'carried',
      from: 2024,
    });
  });

  it('does not draw Fire in 2015', () => {
    expect(at('Fire', 2015)).toEqual({ year: 2015, kind: 'none' });
    expect(at('Fire', 2016)).toEqual({ year: 2016, kind: 'data' });
  });

  it('carries Built back before 2023 and forward after it', () => {
    expect(at('Built', 2018)).toEqual({
      year: 2018,
      kind: 'carried',
      from: 2023,
    });
    expect(at('Built', 2023)).toEqual({ year: 2023, kind: 'data' });
    expect(at('Built', 2025)).toEqual({
      year: 2025,
      kind: 'carried',
      from: 2023,
    });
  });

  it('carries Tree height on both sides of 2020', () => {
    expect(at('Tree height', 2015)).toMatchObject({ from: 2020 });
    expect(at('Tree height', 2020)).toEqual({ year: 2020, kind: 'data' });
    expect(at('Tree height', 2025)).toMatchObject({ from: 2020 });
  });

  it('keeps the year Treeloss data starts', () => {
    expect(layer('Treeloss').years_since).toBe(2001);
    expect(layer('Crops').years_since).toBeUndefined();
    expect(
      layerCoverage(layer('Treeloss'), years).every(e => e.kind === 'data')
    ).toBe(true);
  });
});
