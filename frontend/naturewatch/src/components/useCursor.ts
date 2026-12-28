import { ref } from 'vue';
import type * as mapboxgl from 'mapbox-gl';
import { markFeature } from '@/catalog/featureLayers';
import type { CardFeature } from '@/catalog/useFeatureCard';
import { loadPlaceName } from '@/places/api';
import { useMeasureStore } from '@/store/MeasureStore';
import useMapLayerStore from '@/store/MapLayerStore';
import usePlacesStore from '@/store/PlacesStore';
import useTimelineStore from '@/store/TimelineStore';
import {
  itemTypeLabel,
  itemsAt,
  placesAt,
  type ItemUnder,
  type ScreenPoint,
} from '@/components/underCursor';

/** The pointer rests this long, in ms, before the place under it is named. */
export const REST_DELAY = 600;
/** A move under this many pixels does not restart the wait. */
const REST_SLOP = 4;
/** A touch held this long, in ms, without moving opens the list. */
export const LONG_PRESS = 500;
/** A long press moves less than this, in pixels. */
const PRESS_SLOP = 10;

/** What the strip shows. */
export interface StripState {
  lng: number;
  lat: number;
  zoom: number;
  /** The top place under the pointer, once it has rested there. */
  name: string | null;
}

/** One row of the right-click list. */
export interface CursorRow {
  key: string;
  item: ItemUnder;
  /** The name, or null while a place's name is read. */
  name: string | null;
  type: string;
}

/** The open right-click list. */
export interface CursorListState {
  lng: number;
  lat: number;
  /** Where it opens, in pixels from the window's corner. */
  x: number;
  y: number;
  /** Where on the map it was opened, in pixels. */
  point: ScreenPoint;
  rows: CursorRow[];
}

/**
 * What is under the cursor: the strip that follows the pointer, and the list
 * a right-click or long press opens. Both read the same lookup.
 * @param readMap - The map, once it is made.
 * @param openCard - Opens a feature's card at a point.
 */
export function useCursor(
  readMap: () => mapboxgl.Map | null,
  openCard: (found: CardFeature, point: ScreenPoint) => void
) {
  const measureStore = useMeasureStore();
  const mapLayerStore = useMapLayerStore();
  const placesStore = usePlacesStore();
  const timelineStore = useTimelineStore();

  const strip = ref<StripState | null>(null);
  const list = ref<CursorListState | null>(null);

  let restTimer: ReturnType<typeof setTimeout> | null = null;
  let restPoint: ScreenPoint | null = null;

  /** Stop waiting to name a place. */
  function stopResting() {
    if (restTimer) clearTimeout(restTimer);
    restTimer = null;
    restPoint = null;
  }

  /** Follow the pointer, and name the place under it once it rests. */
  function onMouseMove(event: mapboxgl.MapMouseEvent) {
    const map = readMap();
    if (!map) return;
    const point: ScreenPoint = { x: event.point.x, y: event.point.y };
    const rested =
      restPoint &&
      Math.abs(point.x - restPoint.x) < REST_SLOP &&
      Math.abs(point.y - restPoint.y) < REST_SLOP;
    strip.value = {
      lng: event.lngLat.lng,
      lat: event.lngLat.lat,
      zoom: map.getZoom(),
      name: rested ? (strip.value?.name ?? null) : null,
    };
    if (rested) return;
    stopResting();
    if (measureStore.busy) return;
    restPoint = point;
    restTimer = setTimeout(async () => {
      restTimer = null;
      const current = readMap();
      if (!current || restPoint !== point) return;
      const top = placesAt(current, point)[0];
      if (!top) return;
      const name = await loadPlaceName(top.id);
      if (name && restPoint === point && strip.value)
        strip.value = { ...strip.value, name };
    }, REST_DELAY);
  }

  /** Keep the last coordinates when the pointer leaves the map, without a place name. */
  function onMouseOut() {
    stopResting();
    if (strip.value) strip.value = { ...strip.value, name: null };
  }

  /** A move changes the place under a still pointer, so the name goes. */
  function onMoveStart() {
    stopResting();
    if (strip.value) strip.value = { ...strip.value, name: null };
    close();
  }

  /** Keep the zoom in the strip current. */
  function onZoom() {
    const map = readMap();
    if (map && strip.value)
      strip.value = { ...strip.value, zoom: map.getZoom() };
  }

  /** Counts the lists opened, so a late name for an earlier list is dropped. */
  let opened = 0;

  /**
   * Open the list of what is under a point.
   * @param point - The point on the map, in pixels.
   * @param lngLat - Its coordinates.
   * @param lngLat.lng - Longitude.
   * @param lngLat.lat - Latitude.
   * @param client - Where to show the list, in pixels from the window's corner.
   */
  function open(
    point: ScreenPoint,
    lngLat: { lng: number; lat: number },
    client: ScreenPoint
  ) {
    const map = readMap();
    if (!map) return;
    clearHover();
    const items = itemsAt(
      map,
      point,
      mapLayerStore.MapLayers,
      timelineStore.activeYear
    );
    const rows: CursorRow[] = items.map((item, index) => ({
      key: item.kind === 'place' ? `place-${item.id}` : `feature-${index}`,
      item,
      name: item.kind === 'place' ? null : item.name,
      type: itemTypeLabel(item),
    }));
    const mine = ++opened;
    list.value = {
      lng: lngLat.lng,
      lat: lngLat.lat,
      x: client.x,
      y: client.y,
      point,
      rows,
    };
    rows.forEach((row, index) => {
      if (row.item.kind !== 'place') return;
      void loadPlaceName(row.item.id).then(name => {
        if (mine !== opened || !list.value) return;
        const next = [...list.value.rows];
        next[index] = { ...next[index], name: name ?? 'Unnamed place' };
        list.value = { ...list.value, rows: next };
      });
    });
  }

  /** The row whose item is outlined, if any. */
  let hovered: CursorRow | null = null;

  /** Remove the outline of the hovered row. */
  function clearHover() {
    if (!hovered) return;
    if (hovered.item.kind === 'place')
      placesStore.hoverPlace(hovered.item.id, false);
    else {
      const map = readMap();
      if (map) markFeature(map, null);
    }
    hovered = null;
  }

  /**
   * Outline a row's place or feature, or none.
   * @param row - The row, or null when the pointer leaves the rows.
   */
  function hover(row: CursorRow | null) {
    clearHover();
    if (!row) return;
    hovered = row;
    if (row.item.kind === 'place') placesStore.hoverPlace(row.item.id, true);
    else {
      const map = readMap();
      if (map) markFeature(map, row.item.found.hit);
    }
  }

  /**
   * Open a row's place or feature, and close the list.
   * @param row - The row.
   */
  function choose(row: CursorRow) {
    const state = list.value;
    close();
    if (!state) return;
    if (row.item.kind === 'place') {
      placesStore.selectPlace(row.item.id, 'map');
      return;
    }
    openCard(row.item.found, state.point);
  }

  /** Close the list and remove any outline. */
  function close() {
    clearHover();
    list.value = null;
  }

  let pressTimer: ReturnType<typeof setTimeout> | null = null;
  let pressStart: ScreenPoint | null = null;

  /** Stop waiting for a long press. */
  function stopPress() {
    if (pressTimer) clearTimeout(pressTimer);
    pressTimer = null;
    pressStart = null;
  }

  /** Start waiting for a long press of one finger. */
  function onTouchStart(event: mapboxgl.MapTouchEvent) {
    stopPress();
    if (event.originalEvent.touches.length !== 1) return;
    const point = { x: event.point.x, y: event.point.y };
    const touch = event.originalEvent.touches[0];
    const client = { x: touch.clientX, y: touch.clientY };
    const lngLat = { lng: event.lngLat.lng, lat: event.lngLat.lat };
    pressStart = point;
    pressTimer = setTimeout(() => {
      pressTimer = null;
      pressStart = null;
      open(point, lngLat, client);
    }, LONG_PRESS);
  }

  /** A finger that moves is a drag, not a long press. */
  function onTouchMove(event: mapboxgl.MapTouchEvent) {
    if (!pressStart) return;
    const moved = Math.hypot(
      event.point.x - pressStart.x,
      event.point.y - pressStart.y
    );
    if (moved > PRESS_SLOP || event.originalEvent.touches.length !== 1)
      stopPress();
  }

  /** Open the list on a right-click. */
  function onContextMenu(event: mapboxgl.MapMouseEvent) {
    stopPress();
    open({ x: event.point.x, y: event.point.y }, event.lngLat, {
      x: event.originalEvent.clientX,
      y: event.originalEvent.clientY,
    });
  }

  /** Listen on the map. Call once, after the map is made. */
  function bind(map: mapboxgl.Map) {
    map.on('mousemove', onMouseMove);
    map.on('mouseout', onMouseOut);
    map.on('movestart', onMoveStart);
    map.on('zoom', onZoom);
    map.on('contextmenu', onContextMenu);
    map.on('touchstart', onTouchStart);
    map.on('touchmove', onTouchMove);
    map.on('touchend', stopPress);
    map.on('touchcancel', stopPress);
  }

  return { strip, list, bind, hover, choose, close };
}
