import { describe, expect, it } from 'vitest';
import {
  AFRICA_VIEW,
  START_VIEW_KEY,
  loadStartView,
  parseStartView,
  saveStartView,
} from '../startView';

/** A storage that keeps values in memory. */
function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: key => values.get(key) ?? null,
    key: index => [...values.keys()][index] ?? null,
    removeItem: key => void values.delete(key),
    setItem: (key, value) => void values.set(key, value),
  };
}

/** A storage the browser refuses, as in some private windows. */
const blocked = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
} as unknown as Storage;

const view = {
  center: [35.2, -2.3] as [number, number],
  zoom: 8.4,
  bearing: 12,
  pitch: 30,
};

describe('the start view', () => {
  it('opens on Africa the first time', () => {
    expect(loadStartView(memoryStorage())).toEqual(AFRICA_VIEW);
  });

  it('opens on the view kept last time', () => {
    const storage = memoryStorage();
    saveStartView(view, storage);
    expect(loadStartView(storage)).toEqual(view);
  });

  it('opens on Africa when the kept view cannot be read', () => {
    const storage = memoryStorage();
    storage.setItem(START_VIEW_KEY, '{not json');
    expect(loadStartView(storage)).toEqual(AFRICA_VIEW);
  });

  it('refuses a view with a value missing or out of range', () => {
    const text = (value: object) => JSON.stringify({ ...view, ...value });
    expect(parseStartView(text({ center: [200, 0] }))).toBeNull();
    expect(parseStartView(text({ center: [0] }))).toBeNull();
    expect(parseStartView(text({ zoom: 'far' }))).toBeNull();
    expect(parseStartView(text({ zoom: null }))).toBeNull();
    expect(parseStartView(text({ pitch: 90 }))).toBeNull();
    expect(parseStartView('null')).toBeNull();
    expect(parseStartView(null)).toBeNull();
  });

  it('opens on Africa, and saves nothing, when storage is blocked', () => {
    expect(loadStartView(blocked)).toEqual(AFRICA_VIEW);
    expect(() => saveStartView(view, blocked)).not.toThrow();
  });
});
