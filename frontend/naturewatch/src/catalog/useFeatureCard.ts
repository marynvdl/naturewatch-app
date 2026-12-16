import { ref, watch } from 'vue';
import type * as mapboxgl from 'mapbox-gl';
import { useMeasureStore } from '@/store/MeasureStore';
import useMapLayerStore from '@/store/MapLayerStore';
import useTimelineStore from '@/store/TimelineStore';
import {
  cardMinZoom,
  featureAt,
  featureCard,
  featureGroup,
  hitPart,
  layerBase,
  featureSourceId,
  webUrl,
  type FeatureCardContent,
} from '@/catalog/featureLayers';
import {
  damProperties,
  knownDam,
  loadDam,
  type DamRecord,
} from '@/catalog/dams';
import type { CatalogFeatures } from '@/catalog/types';

/** An open feature card, at a point on the map in pixels. */
export interface OpenFeatureCard extends FeatureCardContent {
  base: string;
  /** The feature's group, so turning it off in the filter closes the card. */
  group: string;
  /** The dam's Wikipedia article. */
  articleUrl?: string;
  /** Whether the details are on their way, or could not be read. */
  details?: 'loading' | 'failed';
  x: number;
  y: number;
}

/** A tap moves less than this, in pixels, and lasts less than this, in ms. */
const TAP_SLOP = 10;
const TAP_TIME = 500;

/**
 * The area of a dam's reservoir. A wall does not carry it, so it is read from
 * the dam's reservoir or point among the loaded tiles.
 * @param map - The map.
 * @param base - Map id of the catalog layer for the year.
 * @param parts - The layer's parts.
 * @param properties - The clicked feature's properties.
 */
export function damArea(
  map: mapboxgl.Map,
  base: string,
  parts: CatalogFeatures[],
  properties: Record<string, unknown>
): unknown {
  if (properties.area_km2 !== undefined) return properties.area_km2;
  for (const part of parts.filter(entry => entry.card.record === 'dams')) {
    const found = map
      .querySourceFeatures(featureSourceId(base, parts, part), {
        sourceLayer: part.sourceLayer,
        filter: [
          'all',
          ['==', ['get', 'dam_id'], String(properties.dam_id)],
          ['has', 'area_km2'],
        ],
      })
      .find(feature => feature.properties?.area_km2 !== undefined);
    if (found) return found.properties?.area_km2;
  }
  return undefined;
}

/**
 * The card of a clicked catalog feature, such as a power site or a dam.
 * A click or tap on a feature opens it. A click elsewhere, a map move,
 * Escape, or turning the layer off closes it.
 * @param readMap - The map, once it exists.
 */
export function useFeatureCard(readMap: () => mapboxgl.Map | null) {
  const measureStore = useMeasureStore();
  const mapLayerStore = useMapLayerStore();
  const timelineStore = useTimelineStore();
  const card = ref<OpenFeatureCard | null>(null);

  /** Counts the choices, so a late answer for an earlier click is dropped. */
  let choice = 0;

  /** Close the card. */
  function close() {
    choice += 1;
    card.value = null;
  }

  /** Open the card of the feature under a point, or close the open one. */
  function choose(point: mapboxgl.Point) {
    const map = readMap();
    // A click while measuring or editing places a point. It opens no card.
    if (!map || measureStore.busy) return;
    const hit = featureAt(map, point);
    const layer = hit
      ? mapLayerStore.MapLayers.find(
          entry =>
            entry.visible &&
            entry.features &&
            layerBase(entry, timelineStore.activeYear) === hit.base
        )
      : undefined;
    const parts = layer?.features;
    const part = hit && parts ? hitPart(parts, hit) : undefined;
    if (!hit || !parts || !part || map.getZoom() < cardMinZoom(part)) {
      close();
      return;
    }
    const at = {
      base: hit.base,
      group: featureGroup(part, hit.properties),
      x: point.x,
      y: point.y,
    };
    choice += 1;
    if (part.card.record !== 'dams') {
      card.value = { ...featureCard(part, hit.properties), ...at };
      return;
    }
    const properties = {
      ...hit.properties,
      area_km2: damArea(map, hit.base, parts, hit.properties),
    };
    /** Show the dam with what is known of its row. */
    const show = (record: DamRecord) => {
      const article =
        record.status === 'ok' ? webUrl(record.row.wikipedia) : null;
      card.value = {
        ...featureCard(part, damProperties(properties, record)),
        ...at,
        ...(article ? { articleUrl: article } : {}),
        ...(record.status === 'loading' ? { details: 'loading' as const } : {}),
        ...(record.status === 'error' ? { details: 'failed' as const } : {}),
      };
    };
    const known = knownDam(properties);
    show(known);
    if (known.status !== 'loading') return;
    const mine = choice;
    void loadDam(String(hit.properties.dam_id))
      .catch((): DamRecord => ({ status: 'error' }))
      .then(record => {
        if (mine === choice) show(record);
      });
  }

  let touchStart: { x: number; y: number; time: number } | null = null;
  let lastTap = -Infinity;

  /** Open the card of a clicked feature. */
  function onClick(event: mapboxgl.MapMouseEvent) {
    // A click just after a tap is the browser's copy of that tap.
    if (event.originalEvent.timeStamp - lastTap < 800) return;
    choose(event.point);
  }

  /** Note where a one-finger touch began. */
  function onTouchStart(event: mapboxgl.MapTouchEvent) {
    touchStart =
      event.originalEvent.touches.length === 1
        ? {
            x: event.point.x,
            y: event.point.y,
            time: event.originalEvent.timeStamp,
          }
        : null;
  }

  /** Mapbox Draw, which Measure uses, cancels the click a tap makes, so a tap is read from the touch. */
  function onTouchEnd(event: mapboxgl.MapTouchEvent) {
    const start = touchStart;
    touchStart = null;
    if (!start) return;
    const time = event.originalEvent.timeStamp;
    const moved = Math.hypot(event.point.x - start.x, event.point.y - start.y);
    if (moved > TAP_SLOP || time - start.time > TAP_TIME) return;
    lastTap = time;
    choose(event.point);
  }

  /** Close on Escape. */
  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') close();
  }

  /** Listen on the map. Call once, after the map is made. */
  function bind(map: mapboxgl.Map) {
    map.on('click', onClick);
    map.on('touchstart', onTouchStart);
    map.on('touchend', onTouchEnd);
    map.on('movestart', close);
  }

  watch(card, (open, was) => {
    if (open && !was) document.addEventListener('keydown', onKeydown);
    if (!open && was) document.removeEventListener('keydown', onKeydown);
  });

  watch(() => timelineStore.activeYear, close);

  // Turning the layer or the card's group off closes the card.
  watch(
    () =>
      mapLayerStore.MapLayers.filter(entry => entry.visible && entry.features)
        .map(
          entry =>
            `${entry.title}:${(entry.feature_groups_off ?? []).join(',')}`
        )
        .join('|'),
    () => {
      const open = card.value;
      if (!open) return;
      const layer = mapLayerStore.MapLayers.find(
        entry =>
          entry.visible &&
          entry.features &&
          layerBase(entry, timelineStore.activeYear) === open.base
      );
      if (!layer || layer.feature_groups_off?.includes(open.group)) close();
    }
  );

  return { card, close, bind };
}
