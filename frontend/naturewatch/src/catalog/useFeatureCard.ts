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
  type FeatureHit,
} from '@/catalog/featureLayers';
import {
  damProperties,
  knownDam,
  loadDam,
  type DamRecord,
} from '@/catalog/dams';
import type { CatalogFeatures } from '@/catalog/types';
import type MapLayer from '@/interfaces/MapLayerInterface';
import type { DamTarget } from '@/corrections/damEdits';
import useDamEditsStore from '@/store/DamEditsStore';
import { correctionAt } from '@/corrections/outlines';

/** An open feature card, at a point on the map in pixels. */
export interface OpenFeatureCard extends FeatureCardContent {
  base: string;
  /** The feature's group, so turning it off in the filter closes the card. */
  group: string;
  /** The dam's Wikipedia article. */
  articleUrl?: string;
  /** Whether the details are on their way, or could not be read. */
  details?: 'loading' | 'failed';
  /** The dam, once its details are known, for an admin to edit. */
  dam?: DamTarget;
  x: number;
  y: number;
}

/** A feature that opens a card, with the part it belongs to. */
export interface CardFeature {
  hit: FeatureHit;
  parts: CatalogFeatures[];
  part: CatalogFeatures;
}

/**
 * The part of a hit whose card opens at this zoom, or null.
 * @param layers - The catalog layers.
 * @param year - The timeline year.
 * @param hit - A drawn feature.
 * @param zoom - The map zoom.
 */
export function cardFeature(
  layers: MapLayer[],
  year: number,
  hit: FeatureHit,
  zoom: number
): CardFeature | null {
  const layer = layers.find(
    entry =>
      entry.visible && entry.features && layerBase(entry, year) === hit.base
  );
  const parts = layer?.features;
  const part = parts ? hitPart(parts, hit) : undefined;
  if (!parts || !part || zoom < cardMinZoom(part)) return null;
  return { hit, parts, part };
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
  const damEdits = useDamEditsStore();
  const card = ref<OpenFeatureCard | null>(null);

  /** Counts the choices, so a late answer for an earlier click is dropped. */
  let choice = 0;
  /** Reads the open dam again and shows it. Null when no dam is open. */
  let refresh: (() => void) | null = null;

  /** Close the card. */
  function close() {
    choice += 1;
    refresh = null;
    card.value = null;
  }

  /** Open the card of the feature under a point, or close the open one. */
  function choose(point: mapboxgl.Point) {
    const map = readMap();
    // A click while measuring or editing places a point. It opens no card.
    if (!map || measureStore.busy) return;
    // Inside a correction, while the Corrections list is open, the click is the correction's.
    if (correctionAt(map, point)) {
      close();
      return;
    }
    const hit = featureAt(map, point);
    const found = hit
      ? cardFeature(
          mapLayerStore.MapLayers,
          timelineStore.activeYear,
          hit,
          map.getZoom()
        )
      : null;
    if (!found) {
      close();
      return;
    }
    open(found, point);
  }

  /**
   * Open the card of one feature at a point.
   * @param found - The feature and its part.
   * @param point - Where the card points, in pixels.
   * @param point.x - From the map's left edge.
   * @param point.y - From the map's top edge.
   */
  function open(found: CardFeature, point: { x: number; y: number }) {
    const map = readMap();
    if (!map) return;
    const { hit, parts, part } = found;
    const at = {
      base: hit.base,
      group: featureGroup(part, hit.properties),
      x: point.x,
      y: point.y,
    };
    choice += 1;
    refresh = null;
    if (part.card.record !== 'dams') {
      card.value = { ...featureCard(part, hit.properties), ...at };
      return;
    }
    const properties: Record<string, unknown> = {
      ...hit.properties,
      area_km2: damArea(map, hit.base, parts, hit.properties),
    };
    const damId = String(hit.properties.dam_id);
    const { lng, lat } = map.unproject([point.x, point.y]);
    /** Show the dam with what is known of its row. */
    const show = (record: DamRecord) => {
      const row = record.status === 'ok' ? record.row : null;
      const settled = record.status === 'ok' || record.status === 'none';
      const since = row ? row.since : properties.since;
      const article =
        record.status === 'ok' ? webUrl(record.row.wikipedia) : null;
      card.value = {
        ...featureCard(part, damProperties(properties, record)),
        ...at,
        ...(article ? { articleUrl: article } : {}),
        ...(record.status === 'loading' ? { details: 'loading' as const } : {}),
        ...(record.status === 'error' ? { details: 'failed' as const } : {}),
        ...(settled
          ? {
              dam: {
                damId,
                name: row?.name ?? null,
                since: since ? Number(since) : null,
                barrier: String(row?.barrier ?? properties.barrier),
                lon: lng,
                lat,
              },
            }
          : {}),
      };
    };
    const mine = choice;
    /** Show what is known, and read the row when it is not. */
    const read = () => {
      const known = knownDam(properties, damEdits.ids.has(damId));
      show(known);
      if (known.status !== 'loading') return;
      void loadDam(damId)
        .catch((): DamRecord => ({ status: 'error' }))
        .then(record => {
          if (mine === choice) show(record);
        });
    };
    refresh = read;
    read();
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

  // A saved or reviewed edit changes the open dam.
  watch(
    () => damEdits.version,
    () => refresh?.()
  );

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

  return { card, close, bind, open };
}
