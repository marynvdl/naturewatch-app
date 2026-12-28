import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import usePlacesStore from '@/store/PlacesStore';
import { REST_DELAY, LONG_PRESS, useCursor } from '../useCursor';

vi.mock('@/places/api', async importOriginal => ({
  ...(await importOriginal<typeof import('@/places/api')>()),
  loadPlaceName: vi.fn(async (id: string) => `Name of ${id}`),
}));

type Handler = (event: unknown) => void;

/** A map with a park and an ecoregion under every point, and no features. */
function fakeMap() {
  const handlers: Record<string, Handler[]> = {};
  const places = [
    { layer: { id: 'ecoregions-fill' }, properties: { id: 'eco' } },
    { layer: { id: 'places-fill' }, properties: { id: 'park' } },
  ];
  return {
    handlers,
    on: vi.fn((type: string, handler: Handler) => {
      (handlers[type] ??= []).push(handler);
    }),
    fire(type: string, event: unknown) {
      (handlers[type] ?? []).forEach(handler => handler(event));
    },
    getZoom: () => 6.25,
    getLayer: vi.fn((id: string) => ({ id })),
    getLayoutProperty: vi.fn(() => 'visible'),
    getStyle: () => ({ layers: [] }),
    setFilter: vi.fn(),
    queryRenderedFeatures: vi.fn(() => places),
  };
}

/** A pointer event at a point. */
function at(x: number, y: number) {
  return {
    point: { x, y },
    lngLat: { lng: 26 + x / 100, lat: -15 - y / 100 },
    originalEvent: {
      clientX: x + 10,
      clientY: y + 20,
      touches: [{ clientX: x + 10, clientY: y + 20 }],
    },
  };
}

describe('useCursor', () => {
  let map: ReturnType<typeof fakeMap>;
  const openCard = vi.fn();

  beforeEach(() => {
    setActivePinia(createPinia());
    map = fakeMap();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('follows the pointer and names the top place once it rests', async () => {
    const cursor = useCursor(() => map as never, openCard);
    cursor.bind(map as never);

    map.fire('mousemove', at(40, 50));
    expect(cursor.strip.value).toMatchObject({ zoom: 6.25, name: null });
    await vi.advanceTimersByTimeAsync(REST_DELAY - 100);
    expect(cursor.strip.value?.name).toBeNull();
    // A small move keeps waiting.
    map.fire('mousemove', at(42, 51));
    await vi.advanceTimersByTimeAsync(200);
    expect(cursor.strip.value?.name).toBe('Name of park');
    expect(cursor.strip.value?.lng).toBeCloseTo(26.42);

    // A bigger move clears the name until the pointer rests again.
    map.fire('mousemove', at(90, 90));
    expect(cursor.strip.value?.name).toBeNull();

    map.fire('mouseout', {});
    expect(cursor.strip.value).not.toBeNull();
    expect(cursor.strip.value?.name).toBeNull();
  });

  it('lists what is under a right-click, outlines a hovered row, and opens a chosen one', async () => {
    const store = usePlacesStore();
    const select = vi.spyOn(store, 'selectPlace');
    const cursor = useCursor(() => map as never, openCard);
    cursor.bind(map as never);

    map.fire('contextmenu', at(40, 50));
    expect(cursor.list.value).toMatchObject({ x: 50, y: 70 });
    expect(cursor.list.value?.rows.map(row => [row.name, row.type])).toEqual([
      [null, 'Conservation area'],
      [null, 'Ecoregion'],
    ]);
    await flushPromises();
    expect(cursor.list.value?.rows.map(row => row.name)).toEqual([
      'Name of park',
      'Name of eco',
    ]);

    const [park, eco] = cursor.list.value!.rows;
    cursor.hover(park);
    expect(store.hoveredId).toBe('park');
    cursor.hover(eco);
    expect(store.hoveredId).toBe('eco');
    cursor.hover(null);
    expect(store.hoveredId).toBeNull();

    cursor.choose(eco);
    expect(select).toHaveBeenCalledWith('eco', 'map');
    expect(cursor.list.value).toBeNull();
  });

  it('opens the list with a long press, not with a drag', async () => {
    const cursor = useCursor(() => map as never, openCard);
    cursor.bind(map as never);

    map.fire('touchstart', at(40, 50));
    map.fire('touchmove', at(70, 50));
    await vi.advanceTimersByTimeAsync(LONG_PRESS + 50);
    expect(cursor.list.value).toBeNull();

    map.fire('touchstart', at(40, 50));
    map.fire('touchmove', at(43, 52));
    await vi.advanceTimersByTimeAsync(LONG_PRESS + 50);
    expect(cursor.list.value?.rows).toHaveLength(2);

    map.fire('movestart', {});
    expect(cursor.list.value).toBeNull();
  });
});
