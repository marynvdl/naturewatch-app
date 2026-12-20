import { describe, expect, it } from 'vitest';
import {
  GLIDE_MS,
  distanceKm,
  easeInOut,
  moveKind,
  viewWidthKm,
} from '../mapMoves';

describe('moves the app makes', () => {
  it('glides a short move, longer the further it goes', () => {
    const near = moveKind(0.2, 0.5);
    const further = moveKind(1.5, 1);
    expect(near).toEqual({ kind: 'glide', duration: GLIDE_MS.min + 125 });
    expect(further.kind).toBe('glide');
    expect(further.duration).toBeGreaterThan(near.duration);
    expect(moveKind(2, 4)).toEqual({ kind: 'glide', duration: GLIDE_MS.max });
  });

  it('flies a move that is far, or changes the zoom a lot', () => {
    // Three seconds, and one more for each doubling or each two zoom levels
    expect(moveKind(2.5, 0)).toEqual({ kind: 'flight', duration: 4322 });
    expect(moveKind(0.5, -5)).toEqual({ kind: 'flight', duration: 5500 });
    expect(moveKind(8, 0)).toEqual({ kind: 'flight', duration: 6000 });
    expect(moveKind(64, 0)).toEqual({ kind: 'flight', duration: 8000 });
    expect(moveKind(Infinity, 0)).toEqual({ kind: 'flight', duration: 8000 });
    expect(moveKind(Number.NaN, 0)).toEqual({ kind: 'flight', duration: 8000 });
  });

  it('measures distance on the ground and the width of the view', () => {
    // Nairobi to Kampala is about 500 km
    expect(distanceKm([36.82, -1.29], [32.58, 0.35])).toBeCloseTo(505, -1);
    // At zoom 0 on the equator, 512 px span the Earth
    expect(viewWidthKm(512, 0, 0)).toBeCloseTo(40075, 0);
    expect(viewWidthKm(512, 1, 60)).toBeCloseTo(40075 / 4, 0);
  });

  it('eases slowly at both ends', () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
    expect(easeInOut(0.1)).toBeLessThan(0.1);
    expect(easeInOut(0.9)).toBeGreaterThan(0.9);
  });
});
